// J and Z: letters that are movements. All tracking points here are made up (see
// tests/helpers/fake-hand.mjs). No real recordings of J or Z have been tested yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPipeline } from "../src/signs/pipeline.js";
import { createRecognizer } from "../src/signs/recognizer.js";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { motionFrame, classifyMotion, classifyMotionLetter, onlyFingerUp } from "../src/signs/motion.js";
import { handShape, featuresWorld } from "../src/signs/hand-shape.js";
import { classifyBuiltIn } from "../src/signs/rules.js";
import { SHAPES, POINTING, mirror, rotate, seeded, handAt, thumbSideX, jPath, zPath, polyline } from "./helpers/fake-hand.mjs";

const DT = 33;   // about 30 frames a second
const PINKY = 20, INDEX = 8;

// ---------- building frame sequences ----------
// Each step is a list of { hand, say } frames; `say` is only read by the test reader below.
// size: palm length as a share of the image width. at: where the fingertip starts.
function holdStill(makeHand, frames, { tipIndex = PINKY, at = { x: 0.5, y: 0.4 }, size = 0.15, jitter = 0.03, seed = 1, say } = {}) {
  const random = seeded(seed);
  return Array.from({ length: frames }, () => {
    const tip = { x: at.x + (random() - 0.5) * 2 * jitter * size, y: at.y + (random() - 0.5) * 2 * jitter * size };
    return { hand: handAt(makeHand(), tip, size, tipIndex), say };
  });
}
// Moves the fingertip along `path` (palm lengths from the start point).
function trace(makeHand, path, { tipIndex = PINKY, at = { x: 0.5, y: 0.4 }, size = 0.15, say } = {}) {
  return path.map((p) => ({ hand: handAt(makeHand(), { x: at.x + p.x * size, y: at.y + p.y * size }, size, tipIndex), say }));
}
// Same number of frames spread over `ms`, by resampling the path.
function resample(path, frames) {
  return Array.from({ length: frames }, (_, i) => {
    const u = (i / (frames - 1)) * (path.length - 1), a = Math.floor(u), b = Math.min(path.length - 1, a + 1), k = u - a;
    return { x: path[a].x + (path[b].x - path[a].x) * k, y: path[a].y + (path[b].y - path[a].y) * k };
  });
}
const gone = (frames) => Array.from({ length: frames }, () => ({ hand: null }));

// Feeds frames to a pipeline. Returns what was emitted and the next free time.
function play(pipeline, frames, t0 = 0) {
  const emitted = [];
  let t = t0;
  for (const f of frames) {
    const out = pipeline.handle({ hand: f.hand, worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t, say: f.say });
    if (out.emitted) emitted.push(out.emitted);
    t += DT;
  }
  return { emitted, t };
}
async function playAsync(pipeline, frames, t0 = 0) {
  const emitted = [];
  let t = t0;
  for (const f of frames) {
    const out = pipeline.handle({ hand: f.hand, worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t,
      image: () => "data:image/jpeg;base64,AAAA" });
    if (out.emitted) emitted.push(out.emitted);
    t += DT;
    await new Promise((r) => setImmediate(r));
  }
  return { emitted, t };
}

// A test reader that says whatever the frame's `say` field says, so a test can spell any word.
const sayReader = () => ({
  name: "test", async ready() {}, reset() {},
  read: (frame) => frame.say ? { label: frame.say, kind: /^[A-Z]$/.test(frame.say) ? "letter" : "shape", confidence: null, source: "test" }
    : { label: null, kind: null, confidence: null, source: "test" }
});
const rules = () => createPipeline({ recognizer: createRecognizer("rules") });

// A J: a short still "I" (shorter than the 10 frames a letter needs), then the hook.
function signJ(makeHand = SHAPES.I, { frames = 24, size = 0.15, at, holdFrames = 4, side, say } = {}) {
  const s = side ?? thumbSideX(makeHand());
  const start = at ?? { x: 0.5, y: 0.35 };
  return [
    ...holdStill(makeHand, holdFrames, { at: start, size, say }),
    ...trace(makeHand, resample(jPath(s, 24), frames), { at: start, size, say })
  ];
}
function signZ(makeHand = POINTING, { frames = 30, size = 0.15, at, holdFrames = 4, dir = 1, say } = {}) {
  const start = at ?? { x: 0.45, y: 0.3 };
  return [
    ...holdStill(makeHand, holdFrames, { tipIndex: INDEX, at: start, size, say }),
    ...trace(makeHand, resample(zPath(dir, 30), frames), { tipIndex: INDEX, at: start, size, say })
  ];
}

// ---------- the shapes the movements start from ----------
test("the fake hands used here have the right finger states", () => {
  const upright = (h) => rotate(h, 180);
  assert.equal(handShape(upright(SHAPES.I())).fingers, "CCCE");
  assert.equal(handShape(upright(POINTING())).fingers, "ECCC");
  assert.equal(classifyBuiltIn(upright(SHAPES.I())), "I");
  assert.ok(onlyFingerUp("CCCE", "pinky") && onlyFingerUp("ECCC", "index"));
  assert.ok(onlyFingerUp("CC?E", "pinky", true) && onlyFingerUp("CCC?", "pinky", true));
  assert.ok(!onlyFingerUp("CCCE", "index") && !onlyFingerUp("ECCE", "pinky", true) && !onlyFingerUp("??CE", "pinky", true));
  assert.equal(thumbSideX(SHAPES.I()), -thumbSideX(mirror(SHAPES.I())));
});

// ---------- J ----------
test("J with the right hand", () => {
  const p = rules();
  const { emitted } = play(p, signJ(SHAPES.I));
  // The fake hand keeps the I shape while it moves, so the reader names "I" partway down;
  // the J then takes that I back.
  assert.deepEqual(emitted.map((e) => [e.label, e.replaces]), [["I", undefined], ["J", "I"]]);
  assert.equal(p.text(), "J");
});

test("J with the left hand (mirror image, hook goes the other way across the image)", () => {
  const p = rules();
  const left = () => mirror(SHAPES.I());
  assert.equal(thumbSideX(left()), 1);
  play(p, signJ(left));
  assert.equal(p.text(), "J");
});

test("a hook away from the thumb side is not a J when the thumb side is clear", () => {
  const p = rules();
  play(p, signJ(SHAPES.I, { side: -thumbSideX(SHAPES.I()) }));
  assert.equal(p.text(), "I");   // just the held I shape
});

test("J slow (1.5 s) and fast (0.4 s)", () => {
  for (const frames of [45, 12]) {
    const p = rules();
    play(p, signJ(SHAPES.I, { frames }));
    assert.equal(p.text(), "J", frames + " frames");
  }
});

test("J small and far away, and big and close, anywhere in the picture", () => {
  for (const [size, at] of [[0.05, { x: 0.15, y: 0.1 }], [0.35, { x: 0.6, y: 0.2 }], [0.1, { x: 0.85, y: 0.6 }]]) {
    const p = rules();
    play(p, signJ(SHAPES.I, { size, at }));
    assert.equal(p.text(), "J", "size " + size);
  }
});

// ---------- Z ----------
test("Z, drawn either way across", () => {
  for (const dir of [1, -1]) {
    const p = rules();
    const { emitted } = play(p, signZ(POINTING, { dir }));
    assert.deepEqual(emitted.map((e) => e.label), ["Z"], "dir " + dir);
  }
});

test("Z with the left hand, slow and fast, small and big", () => {
  const left = () => mirror(POINTING());
  for (const opts of [{ frames: 45 }, { frames: 12 }, { size: 0.05, at: { x: 0.1, y: 0.1 } }, { size: 0.3, at: { x: 0.3, y: 0.2 } }]) {
    for (const hand of [POINTING, left]) {
      const p = rules();
      play(p, signZ(hand, { ...opts, dir: hand === left ? -1 : 1 }));
      assert.equal(p.text(), "Z", JSON.stringify(opts));
    }
  }
});

// ---------- things that must not fire ----------
test("I held still gives I, not J", () => {
  const p = rules();
  const { emitted } = play(p, holdStill(SHAPES.I, 90, { jitter: 0.05 }));
  assert.deepEqual(emitted.map((e) => e.label), ["I"]);
  assert.equal(p.text(), "I");
});

test("pointing held still gives no Z (and only the reader's own letter, once)", () => {
  const samples = ["D", "I", "A"].flatMap((w) => [0, 1, 2].map(() => ({
    w, v: featuresWorld(rotate({ D: POINTING, I: SHAPES.I, A: SHAPES.A }[w](), 180), "Right") })));
  const p = createPipeline({ recognizer: createRecognizer("knn", { samples, limit: 0.3 }) });
  const { emitted } = play(p, holdStill(POINTING, 90, { tipIndex: INDEX, jitter: 0.05 }));
  assert.deepEqual(emitted.map((e) => e.label), ["D"]);
});

test("random jitter, slow drift and shaking give no J or Z", () => {
  const random = seeded(42);
  const wander = (n, amp) => Array.from({ length: n }, () => ({ x: (random() - 0.5) * 2 * amp, y: (random() - 0.5) * 2 * amp }));
  const cases = [
    ["I jitter", trace(SHAPES.I, wander(80, 0.12))],
    ["pointing jitter", trace(POINTING, wander(80, 0.12), { tipIndex: INDEX })],
    ["I drifting down and sideways in a straight line", trace(SHAPES.I, resample(polyline([[-0.6, 1.0]], 10), 50))],
    ["I lowered straight down", trace(SHAPES.I, resample(polyline([[0, 1.2]], 10), 30))],
    ["I shaking side to side", trace(SHAPES.I, polyline([[0.3, 0], [-0.3, 0], [0.3, 0], [-0.3, 0], [0.3, 0]], 4))],
    ["pointing shaking side to side", trace(POINTING, polyline([[0.6, 0], [-0.6, 0], [0.6, 0], [-0.6, 0], [0.6, 0]], 4), { tipIndex: INDEX })],
    ["pointing waving while sinking evenly", trace(POINTING, polyline([[0.6, 0.3], [-0.6, 0.3], [0.6, 0.3], [-0.6, 0.3]], 5), { tipIndex: INDEX })],
    ["pointing drifting diagonally", trace(POINTING, resample(polyline([[0.8, 0.8]], 10), 50), { tipIndex: INDEX })]
  ];
  for (const [name, frames] of cases) {
    const p = rules();
    const { emitted } = play(p, frames);
    assert.ok(!emitted.some((e) => e.label === "J" || e.label === "Z"), name + ": " + JSON.stringify(emitted));
  }
});

test("a J traced with a hand that is not the I shape is not a J", () => {
  for (const hand of [SHAPES.B, SHAPES.Y, SHAPES.A]) {
    const p = rules();
    const { emitted } = play(p, signJ(hand, { side: thumbSideX(SHAPES.I()) }));
    assert.ok(!emitted.some((e) => e.label === "J"), JSON.stringify(emitted));
  }
});

test("J and Z still read when the tracker loses the exact shape on some frames mid-movement", () => {
  // On real still photos of J and Z, the finger states were often unsure while the hand moved.
  // Here every third moving frame shows a fist instead.
  const blur = (frames, holdFrames) => frames.map((f, i) => i < holdFrames || i % 3 !== 0 ? f
    : { ...f, hand: handAt(SHAPES.A(), f.hand[PINKY], 0.15, PINKY) });
  const p = rules();
  let t = play(p, blur(signJ(SHAPES.I, { frames: 30 }), 4)).t;
  t = play(p, gone(70), t).t;
  play(p, blur(signZ(POINTING, { frames: 36 }), 4), t);
  assert.deepEqual(p.words, ["J", "Z"]);
});

test("a tracking jump is not a movement", () => {
  const p = rules();
  const frames = [...holdStill(SHAPES.I, 6), ...holdStill(SHAPES.I, 6, { at: { x: 0.45, y: 0.7 } }), ...holdStill(SHAPES.I, 6, { at: { x: 0.2, y: 0.7 } })];
  assert.ok(!play(p, frames).emitted.some((e) => e.label === "J"));
});

// ---------- the I-to-J problem ----------
test("I held, then J: the J replaces the I (not IJ), and the event says so", () => {
  const p = rules();
  const { emitted } = play(p, signJ(SHAPES.I, { holdFrames: 16 }));
  assert.deepEqual(emitted, [{ label: "I", joinLetter: false }, { label: "J", joinLetter: false, replaces: "I" }]);
  assert.equal(p.text(), "J");
});

test("after a J the hand still showing I is not read as another I", () => {
  const p = rules();
  const after = signJ(SHAPES.I);
  const last = after[after.length - 1].hand;
  const tip = last[PINKY];
  play(p, [...after, ...holdStill(SHAPES.I, 40, { at: { x: tip.x, y: tip.y } })]);
  assert.equal(p.text(), "J");
});

test("pointing held, then Z: no stray letter in front of the Z", () => {
  const samples = ["D", "I", "A"].flatMap((w) => [0, 1, 2].map(() => ({
    w, v: featuresWorld(rotate({ D: POINTING, I: SHAPES.I, A: SHAPES.A }[w](), 180), "Right") })));
  const p = createPipeline({ recognizer: createRecognizer("knn", { samples, limit: 0.3 }) });
  const { emitted } = play(p, signZ(POINTING, { holdFrames: 16 }));
  assert.deepEqual(emitted.map((e) => [e.label, e.replaces]), [["D", undefined], ["Z", "D"]]);
  assert.equal(p.text(), "Z");
});

test("HI, then the hand relaxes, then J: the I stays (HIJ), and a long pause makes J its own word", () => {
  const quick = createPipeline({ recognizer: sayReader() });
  let t = play(quick, holdStill(SHAPES.U, 12, { say: "H" })).t;
  t = play(quick, holdStill(SHAPES.I, 16, { say: "I" }), t).t;
  t = play(quick, gone(6), t).t;                                       // hand drops for 0.2 s
  play(quick, signJ(SHAPES.I, { say: "I" }), t);
  assert.equal(quick.text(), "HIJ");

  const later = createPipeline({ recognizer: sayReader() });
  t = play(later, holdStill(SHAPES.U, 12, { say: "H" })).t;
  t = play(later, holdStill(SHAPES.I, 16, { say: "I" }), t).t;
  t = play(later, gone(60), t).t;                                      // 2 s pause
  play(later, signJ(SHAPES.I, { say: "I" }), t);
  assert.deepEqual(later.words, ["HI", "J"]);
});

test("HI, then the hand changes shape, then J from a fresh I hold: HIJ", () => {
  const p = createPipeline({ recognizer: sayReader() });
  let t = play(p, holdStill(SHAPES.U, 12, { say: "H" })).t;
  t = play(p, holdStill(SHAPES.I, 16, { say: "I" }), t).t;
  t = play(p, holdStill(SHAPES.B, 10, { say: null }), t).t;            // a different shape, too short to be read
  const { emitted } = play(p, signJ(SHAPES.I, { holdFrames: 14, say: "I" }), t);
  assert.equal(p.text(), "HIJ");
  assert.equal(emitted.at(-1).replaces, "I");                          // the fresh I was taken back, the first one stayed
});

test("an I held still for more than 1.5 s before the J is kept as its own letter: IJ", () => {
  const p = rules();
  play(p, signJ(SHAPES.I, { holdFrames: 70 }));
  assert.equal(p.text(), "IJ");
});

test("J-O-E joins into JOE", () => {
  const p = createPipeline({ recognizer: sayReader() });
  let t = play(p, signJ(SHAPES.I, { holdFrames: 12, say: "I" })).t;
  t = play(p, holdStill(SHAPES.A, 12, { say: "O" }), t).t;
  play(p, holdStill(SHAPES.B, 12, { say: "E" }), t);
  assert.deepEqual(p.words, ["JOE"]);
});

test("letters before and after a J or Z join too: A-J-A and B-Z-B with the rules reader", () => {
  const p = rules();
  let t = play(p, holdStill(SHAPES.A, 12)).t;
  t = play(p, signJ(SHAPES.I, { holdFrames: 12 }), t).t;
  t = play(p, holdStill(SHAPES.A, 12), t).t;
  t = play(p, gone(70), t).t;
  t = play(p, holdStill(SHAPES.B, 12), t).t;
  t = play(p, signZ(POINTING), t).t;
  play(p, holdStill(SHAPES.B, 12), t);
  assert.deepEqual(p.words, ["AJA", "BZB"]);
});

// ---------- every reader ----------
test("J and Z work with the fitted (knn) reader", () => {
  const samples = ["I", "D", "A"].flatMap((w) => [0, 1, 2].map(() => ({
    w, v: featuresWorld(rotate({ D: POINTING, I: SHAPES.I, A: SHAPES.A }[w](), 180), "Right") })));
  const p = createPipeline({ recognizer: createRecognizer("knn", { samples, limit: 0.3 }) });
  let t = play(p, signJ(SHAPES.I, { holdFrames: 16 })).t;
  t = play(p, gone(70), t).t;
  play(p, signZ(POINTING, { holdFrames: 16 }), t);
  assert.deepEqual(p.words, ["J", "Z"]);
});

test("J works with the remote reader (answers arrive late)", async () => {
  const fetchImpl = async (url) => new Response(JSON.stringify(url.endsWith("health")
    ? { ok: true, model: { configured: true } } : { label: "I", confidence: null, source: "remote:test", ms: 1 }));
  const reader = createRecognizer("remote", { fetchImpl, everyMs: 700 });
  await reader.ready();
  const p = createPipeline({ recognizer: reader });
  const { emitted } = await playAsync(p, signJ(SHAPES.I, { holdFrames: 20 }));
  assert.deepEqual(emitted.map((e) => e.label), ["I", "J"]);
  assert.equal(p.text(), "J");
});

test("J and Z still work next to a taught sign", () => {
  // "Open hand" is far enough from the I and pointing shapes (0.5 apart) that the taught
  // matcher (limit 0.45) does not claim them.
  const taught = [0, 1, 2].map(() => ({ w: "milk", v: featuresWorld(rotate(SHAPES["Open hand"](), 180), "Right") }));
  const p = createPipeline({ recognizer: createRecognizer("rules"), taughtSamples: () => taught });
  let t = play(p, holdStill(SHAPES["Open hand"], 12)).t;
  t = play(p, gone(70), t).t;
  t = play(p, signJ(SHAPES.I), t).t;
  t = play(p, gone(70), t).t;
  play(p, signZ(POINTING), t);
  assert.deepEqual(p.words, ["milk", "J", "Z"]);
});

// ---------- caption builder on its own ----------
test("builder: a moving letter joins a spelled word and can take back the held letter", () => {
  const b = createCaptionBuilder();
  for (let i = 0; i < 12; i++) b.push({ label: "H", kind: "letter" }, i * DT);
  for (let i = 0; i < 12; i++) b.push({ label: "I", kind: "letter" }, 400 + i * DT);
  // I was added at 400 + 9 * 33 = 697 ms, during the hold that started at 400 ms.
  assert.deepEqual(b.motionLetter("J", 1200, { onset: 900, holdStart: 400 }), { label: "J", joinLetter: true, replaces: "I" });
  assert.deepEqual(b.words, ["HJ"]);
  // No hold known: nothing is taken back, the letter just joins.
  assert.deepEqual(b.motionLetter("Z", 1600, { onset: 1300, holdStart: null }), { label: "Z", joinLetter: true });
  assert.deepEqual(b.words, ["HJZ"]);
  // A whole sign is never taken back.
  b.motion("hello", 2000);
  assert.deepEqual(b.motionLetter("J", 2500, { onset: 2100, holdStart: 1500 }), { label: "J", joinLetter: false });
  assert.deepEqual(b.words, ["HJZ", "hello", "J"]);
});

// ---------- the five motion signs are not affected ----------
test("motion signs and moving letters do not mistake each other", () => {
  // A J and a Z, as motion history: the five old motion signs see nothing in them.
  for (const frames of [signJ(SHAPES.I), signZ(POINTING)]) {
    const history = [];
    let fired = null;
    frames.forEach((f, i) => {
      const pts = f.hand.map((p) => ({ ...p }));
      const shape = handShape(pts);
      history.push(motionFrame(f.hand, shape, classifyBuiltIn(pts, shape), null, null, 1, i * DT));
      fired = fired || classifyMotion(history);
    });
    assert.equal(fired, null);
    assert.ok(classifyMotionLetter(history));
  }
  // The old hand-made motion histories (no fingertip data) never give a moving letter.
  const still = { face: null, chest: null, grip: null, flat: false, label: null };
  const yes = Array.from({ length: 12 }, (_, i) => ({ ...still, t: i * 60, label: "S", chest: { x: 0, y: 0.2, wrist: { x: 0.1, y: i % 2 ? 0.55 : 0.3 } } }));
  assert.equal(classifyMotion(yes), "yes");
  assert.equal(classifyMotionLetter(yes), null);
  assert.equal(classifyMotionLetter([]), null);
});
