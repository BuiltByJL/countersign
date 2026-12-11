// One tracked frame in, caption events out. No camera and no page in here, so the whole
// path from hand points to words can be tested.
//
// Order of checks, same as the first version of the app:
//   1. motion signs (hello, thank you, yes, no, please)
//   1b. moving letters (J, Z), read from the finger states of handShape(), not from a reader
//   2. signs the person taught this browser
//   3. the chosen reader (rules, fitted, or remote)
//
// Moving letters and the still letter in front of them: a J starts from the "I" hand and a Z
// from a pointing hand, and the reader may already have named that still shape. The pipeline
// keeps track of the current unbroken hold of a one-finger shape (`hold` below) and gives its
// start time to the caption builder, which takes the still letter back only if it came from
// that same hold and just before the movement (rule written out in caption-builder.js).
// After a moving letter, the shape left on screen is not read again until the hand changes.
//
// Short tracking dropouts: the tracker often loses the hand for a frame or two. A gap of up to
// DROPOUT_MS between two frames with the same hand keeps the movement history, the hold and the
// "quiet" shape, so one lost frame does not cancel a J or Z or let a stray letter in. The page
// calls resetMotion() on every frame with no hand and again when the hand comes back (its side
// changed from none to Right or Left). So resetMotion() is only a request: it is carried out on
// the next frame, unless that frame shows the same hand back within DROPOUT_MS after a dropout.
// A different hand, a longer loss, or a reset with no dropout in between still clears at once.
//
// out.moving: a one-finger hold (the start of a J or Z) whose fingertip has started to travel,
// so a moving letter may be under way. While it is true, out.live is empty: the still letter
// is not yet known to be the answer. (On the page this also keeps a sentence open, through its
// "forming" check, while a slow J is drawn.)

import { features, handShape } from "./hand-shape.js";
import { classifyBuiltIn } from "./rules.js";
import { motionFrame, classifyMotion, classifyMotionLetter, onlyFingerUp, LETTER_MOTION } from "./motion.js";
import { classifyKnn } from "./knn.js";
import { createCaptionBuilder } from "./caption-builder.js";
import { shapePoints } from "./recognizer.js";
import { createDoubleLetterDetector } from "./double-letter.js";

const MOTION_WINDOW_MS = LETTER_MOTION.windowMs;  // how much movement history to keep (motion signs use the last 1.2 s of it)
const MOTION_REST_MS = 1500;     // quiet time after a motion sign fires
const LETTER_REST_MS = 500;      // shorter quiet time after a moving letter, so spelling can go on
const HOLD_GAP_MS = LETTER_MOTION.gapMs;   // a longer break ends a hold
const DROPOUT_MS = 150;          // longest gap between two frames with a hand that is still one movement
                                 //    (3 lost frames at 30 a second, 2 at 20, 1 at 15)

export function createPipeline({ recognizer, taughtSamples = () => [], builtIn = () => true,
    taughtLimit = 0.45, builder = createCaptionBuilder(), doubleLetters = true } = {}) {
  let reader = recognizer;
  let history = [], restUntil = -Infinity;
  let hold = null;     // { finger: "pinky" | "index", start, last, origin, leftAt }: the current one-finger hold
  let quiet = null;    // { finger }: shape left on screen after a moving letter
  let seen = null;     // { t, side, lost }: the last frame with a hand; lost = frames with no hand since
  let resetAsked = false, lastT = null;
  const doubles = createDoubleLetterDetector();   // the LL in HELLO: a quick hop of the same letter

  // Follow the one-finger hold. It starts on a frame with exactly that finger up and the thumb
  // tucked in, and goes on through frames where that finger is still loosely the only one up.
  // origin and leftAt: where the fingertip was when the hold began, and when it first moved
  // LETTER_MOTION.moved palms away from there (for out.moving).
  function followHold(frame, t) {
    if (hold && t - hold.last <= HOLD_GAP_MS && onlyFingerUp(frame.fingers, hold.finger, true)) {
      hold.last = t;
      const tip = frame.tips?.[hold.finger];
      if (hold.leftAt === null && tip && hold.origin && frame.palm2d > 0 &&
          Math.hypot(tip.x - hold.origin.x, tip.y - hold.origin.y) / frame.palm2d >= LETTER_MOTION.moved) hold.leftAt = t;
      return;
    }
    const finger = frame.thumbOut ? null : ["pinky", "index"].find((f) => onlyFingerUp(frame.fingers, f));
    if (finger) hold = { finger, start: t, last: t, origin: frame.tips?.[finger] || null, leftAt: null };
    else if (hold && t - hold.last > HOLD_GAP_MS) hold = null;
  }
  // True while the shape a moving letter ended on is still up: its reading is not used.
  // Ends at once when the hand leaves or shows another shape, so the next letter is not slowed.
  function stillQuiet(frame) {
    if (quiet && frame && onlyFingerUp(frame.fingers, quiet.finger, true)) return true;
    quiet = null;
    return false;
  }
  function forget() { history = []; hold = null; quiet = null; doubles.reset(); }

  return {
    get words() { return builder.words; },
    text: () => builder.text(),
    setRecognizer(next) { reader?.reset?.(); reader = next; builder.reset(); },
    // A request, carried out on the next frame (see "Short tracking dropouts" above).
    resetMotion() { resetAsked = true; },
    reset() { forget(); seen = null; resetAsked = false; restUntil = -Infinity; builder.reset(); reader?.reset?.(); },
    clear() { forget(); seen = null; resetAsked = false; builder.clear(); },
    // The Undo word button: the next letter starts a new word (see caption-builder.js).
    breakWord() { doubles.reset(); builder.breakWord(); },

    handle(frame) {
      const t = frame.t;
      // The clock went back (should not happen with performance.now(), but a test or another
      // clock might): old movement and rest times mean nothing now.
      if (lastT !== null && t < lastT) { forget(); seen = null; restUntil = -Infinity; }
      lastT = t;
      const on = builtIn();
      const points = on ? shapePoints(frame) : null;
      const shape = handShape(points);
      const ruleLabel = shape ? classifyBuiltIn(points, shape) : null;
      const now = shape ? motionFrame(frame.hand, shape, ruleLabel, frame.face, frame.pose, frame.aspect || 1, t) : null;
      const side = frame.handedness ?? null;
      // A short dropout: no hand now, but one was seen within DROPOUT_MS. Keep everything.
      const dropout = !now && seen !== null && t - seen.t <= DROPOUT_MS;
      if (now) {
        const back = seen && seen.lost && seen.side === side && t - seen.t <= DROPOUT_MS;
        if (resetAsked && !back) forget();
        seen = { t, side, lost: false };
        followHold(now, t);
      } else if (dropout) {
        seen.lost = true;
      } else {
        forget();
        seen = null;
      }
      resetAsked = false;

      if (now && t >= restUntil) {
        history = history.filter((f) => t - f.t <= MOTION_WINDOW_MS);
        history.push(now);
        const motion = classifyMotion(history);
        if (motion) {
          history = [];
          restUntil = t + MOTION_REST_MS;
          const emitted = builder.motion(motion, t, ruleLabel);
          return { live: motion, emitted, moving: false, guess: { label: motion, kind: "sign", confidence: null, source: "motion" } };
        }
        const moving = classifyMotionLetter(history);
        if (moving) {
          history = [];
          restUntil = t + LETTER_REST_MS;
          const holdStart = hold && hold.finger === moving.finger ? hold.start : null;
          if (hold) { hold.origin = now.tips?.[hold.finger] || null; hold.leftAt = null; }
          quiet = { finger: moving.finger };
          const emitted = builder.motionLetter(moving.label, t, { onset: moving.onset, holdStart });
          return { live: moving.label, emitted, moving: false, guess: { label: moving.label, kind: "letter", confidence: null, source: "motion" } };
        }
      } else if (now) {
        history = [];   // resting after a sign
      }

      let guess = null;
      const samples = frame.hand ? taughtSamples() : null;
      if (samples && samples.length) {
        const hit = classifyKnn(features(frame.hand), samples, { limit: taughtLimit });
        if (hit) guess = { label: hit.label, kind: "taught", confidence: null, source: "taught" };
      }
      if (!guess && on && reader) guess = reader.read(frame);
      if (!guess) guess = { label: null, kind: null, confidence: null, source: "none" };
      // While the shape a J or Z ended on is still up, it is not read again as a letter.
      // During a short dropout the quiet shape is kept, so it is not read again when the hand returns.
      const counted = (dropout ? quiet !== null : stillQuiet(now)) ? { label: null, kind: null } : guess;
      const moving = !!(now && hold && hold.leftAt !== null && t - hold.leftAt <= LETTER_MOTION.maxMs);
      const out = builder.push(counted, t);
      // A double letter: the same letter again after a quick hop (rule in double-letter.js).
      // Off: a held letter never repeats on its own (the old behavior). The hit is used even while
      // out.moving is true: a hop of I or another one-finger letter moves the fingertip like the
      // start of a J, but a J that is drawn returns earlier in this function and never gets here.
      if (doubleLetters) {
        const hit = doubles.update({ t, label: counted.label, held: builder.heldLetter, hand: frame.hand, aspect: frame.aspect || 1 });
        if (hit && !out.emitted) out.emitted = builder.repeatLetter(hit.label, t, hit.since);
      }
      return { ...out, live: moving ? null : out.live, moving, guess };
    }
  };
}
