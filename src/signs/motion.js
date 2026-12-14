// Signs that need movement: hello, thank you, yes, no, please.
// Hand and face depth have different origins. Use apparent hand size relative to
// face width as a cue for forward motion, and use image coordinates for position.
export function motionFrame(hand, shape, label, mesh, pose, aspect, t) {
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const relative = (point, origin, width) => ({
    x: (point.x - origin.x) / width,
    y: (point.y - origin.y) * aspect / width
  });
  const center = midpoint(hand[0], hand[9]);
  const fingertips = midpoint(hand[8], hand[12]);
  let face = null, chest = null;
  if (mesh?.[454] && mesh[234] && mesh[10] && mesh[152] && mesh[13] && mesh[127] && mesh[356]) {
    const width = Math.abs(mesh[454].x - mesh[234].x);
    if (width > 0.025) {
      const palmSize = Math.hypot(hand[9].x - hand[0].x, (hand[9].y - hand[0].y) * aspect,
        hand[17].x - hand[5].x, (hand[17].y - hand[5].y) * aspect);
      face = {
        ...relative(fingertips, midpoint(mesh[234], mesh[454]), width),
        forehead: Math.min(...[10, 127, 356].map((i) => {
          const p = relative(fingertips, mesh[i], width);
          return Math.hypot(p.x, p.y);
        })),
        mouth: relative(fingertips, midpoint(mesh[13], mesh[152]), width),
        wrist: relative(hand[0], mesh[152], width),
        size: palmSize / width
      };
    }
  }
  const left = pose?.[11], right = pose?.[12];
  if (left && right && (left.visibility ?? 1) >= 0.6 && (right.visibility ?? 1) >= 0.6) {
    const width = Math.abs(left.x - right.x);
    if (width > 0.05) {
      const shoulders = midpoint(left, right);
      const origin = { x: shoulders.x, y: shoulders.y + 0.35 * width / aspect };
      chest = { ...relative(center, origin, width), wrist: relative(hand[0], shoulders, width) };
    }
  }
  const { distance, fingers } = shape;
  const grip = fingers.endsWith("CC") ? {
    open: fingers.startsWith("EE") && Math.min(distance(4, 8), distance(4, 12)) > 0.60,
    closed: Math.max(distance(4, 8), distance(4, 12)) < 0.24
  } : null;
  return { t, label, face, chest, grip, flat: label === "B" || label === "Open hand",
    ...letterTrace(hand, shape, aspect) };
}

// ---------- moving letters: J and Z ----------
// J: the "I" hand (pinky up) while the pinky tip draws a hook: down, then toward the thumb side.
// Z: the pointing hand (index up) while the index tip draws a Z: across, back and down, across.
// The hand shape comes from handShape() finger states ("E" up, "C" curled, "?" unsure), not from
// a reader's letter, so this works the same with every reader (rules, fitted, remote).
// Distances are in palm lengths (wrist to middle knuckle, as seen in the image), so a small
// far-away hand and a big close hand give the same numbers.

const FINGER_SLOT = { index: 0, pinky: 3 };

// Is only this finger up? Strict: exactly "ECCC" (index) or "CCCE" (pinky).
// Loose (used while the hand is moving, when the tracker is less sure): the finger is not
// curled, no other finger is up, and at least two of the other three are clearly curled.
export function onlyFingerUp(fingers, finger, loose = false) {
  const slot = FINGER_SLOT[finger];
  if (typeof fingers !== "string" || fingers.length !== 4 || slot === undefined) return false;
  if (!loose) return fingers === (slot === 0 ? "ECCC" : "CCCE");
  const others = [...fingers].filter((_, i) => i !== slot);
  return fingers[slot] !== "C" && !others.includes("E") && others.filter((s) => s === "C").length >= 2;
}

// The extra numbers a moving letter needs, for one frame. hand: image points (x, y are 0..1).
// y is multiplied by aspect so x and y use the same unit.
function letterTrace(hand, shape, aspect) {
  const point = (i) => ({ x: hand[i].x, y: hand[i].y * aspect });
  // Thumb out, measured the same way the rules measure it (so "Y" does not start a J).
  const across = shape.vector(17, 5);
  const thumbSide = shape.dot(shape.vector(5, 4), across) / (shape.length(across) * shape.palm);
  const thumbOut = thumbSide > 0.35 && shape.distance(2, 4) > 0.45 && shape.joint(2, 3, 4) < -0.80;
  // Which way the thumb side points across the image: index knuckle minus pinky knuckle.
  // Near +1 or -1 when the palm or back of the hand faces the camera, near 0 when edge-on.
  const kx = hand[5].x - hand[17].x, ky = (hand[5].y - hand[17].y) * aspect, kz = (hand[5].z ?? 0) - (hand[17].z ?? 0);
  // Which face of the hand the camera sees: the direction the palm points, toward or away from the
  // camera, from -1 to 1. Its sign flips when the wrist rolls over, whichever way the fingers point.
  const u = shape.vector(0, 9), w = shape.vector(17, 5);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  return {
    fingers: shape.fingers,
    face2cam: n[2] / (Math.hypot(...n) || 1),
    thumbOut,
    thumbX: kx / (Math.hypot(kx, ky, kz) || 1),
    palm2d: Math.hypot(hand[9].x - hand[0].x, (hand[9].y - hand[0].y) * aspect),
    tips: { index: point(8), pinky: point(20) }
  };
}

// Thresholds, in palm lengths and milliseconds. The path rules (j..., z...) were chosen on made-up
// tracking points only. The roll rule for J (r...) was chosen on real webcam recordings: see
// "J, the wrist roll" below.
export const LETTER_MOTION = {
  windowMs: 2400,      // how far back a moving letter may look (hold before it plus the movement)
  gapMs: 250,          // a longer gap in the shape breaks the path
  minMs: 200,          // faster than this is a tracking glitch, not a letter
  maxMs: 1800,         // slower than this is drifting, not a letter
  jumpPalms: 1.0,      // a fingertip jump bigger than this in one frame (33 ms) is a tracking glitch
  moved: 0.15,         // the fingertip has left the hold once it is this far from where it started
  strictShare: 0.25,   // at least this share of the frames must show the exact shape (on real
                       //    still photos of J and Z taken mid-movement, only 22-40% were exact)
  jDrop: 0.5,          // J: the tip goes down at least this far ...
  jSteep: 0.4,         // ... mostly straight down (sideways at most 0.4 of the drop, about 22 degrees) ...
  jHook: 0.3,          // ... then at least this far toward the thumb side ...
  jTurnDeg: 50,        // ... and its last stretch heads at least 50 degrees away from straight down
  jWobble: 0.12,       // J: the way down strays at most this far from a straight line, and the hook
                       //    swings back or climbs back at most this far (stops random wandering)
                       // jSteep and jWobble were 0.6 and 0.2 until Dec 10, 2026. On the seeded test
                       // bench (tests/helpers/motion-harness.mjs, made-up paths only, 3 x 100 runs):
                       // fast random wandering in the I shape read as J 89 -> 63 of 300; made-up J's
                       // read 300 of 300 both ways at normal noise (0.05 palm), but at heavy noise
                       // (0.1 palm) 295 -> 285 at 15 fps and 299 -> 292 at 30 fps. A small loss.
  jStillMs: 0,         // J: if above 0, the tip must stay within jStillPalms of its start for this long
  jStillPalms: 0.1,    //    before the hook. OFF: on the test bench it cut false J's further but lost
                       //    most J's drawn with no pause and even speed. Turn on only with real recordings.
  rWindowMs: 900,      // J by wrist roll: the other side of the hand was seen at most this long ago ...
  rStart: 0.3,         // ... clearly (face2cam past this, on the opposite side), with the pinky not curled
  rEnd: 0.35,          // the pinky-up hand now shows this side (average face2cam past this) ...
  rPartStart: 0.5,     // ... or only a little past edge-on (rPartEnd), if the turn began from a clear, exact
  rPartEnd: 0.15,      //     I hand facing the other way (a careful signer may not turn all the way) ...
  rEndMs: 120,         // ... in every frame of the last 120 ms (at least 2 frames, 45 ms apart) ...
  rEndSpanMs: 45,
  rStrict: 0.6,        // ... with the exact pinky-up shape in at least this share of those frames
  zTurn: 0.25,         // Z: a sideways reversal must be at least this big to count as a new stroke
  zFirst: 0.5,         // Z: first stroke across at least this far
  zDiagX: 0.35, zDiagY: 0.35,   // Z: the middle stroke goes back at least this far and down at least this far
  zLast: 0.4,          // Z: last stroke across at least this far
  zFlat: 0.6,          // Z: the two across strokes rise or fall at most 0.6 of their width
  zDrop: 0.3           // Z: the middle stroke drops this much more than either across stroke
};

const LETTER_FINGER = { J: "pinky", Z: "index" };
export const fingerForLetter = (label) => LETTER_FINGER[label] || null;

// history: motion frames, oldest first. Returns null or
//   { label: "J" | "Z", finger: "pinky" | "index", onset }   onset: when the fingertip started moving (ms)
export function classifyMotionLetter(history, options = {}) {
  const o = { ...LETTER_MOTION, ...options };
  return rolledJ(history, o) || findLetter(history, "J", o) || findLetter(history, "Z", o);
}

// J, the wrist roll. In real fingerspelling the J is mostly a turn of the forearm: the pinky-up hand
// starts with one side to the camera and ends, pinky still up, with the other side to the camera.
// The pinky tip draws the hook only because the wrist turns. Halfway through, the hand is edge-on,
// and the tracker loses the finger shape for a few frames, so the path rule above almost never saw a
// whole hook: on real webcam clips it found 2 of 88 J's (eval/DEVIATIONS.md, Dec 13).
// This rule only looks at the two ends of the turn:
//   end    the last rEndMs show the pinky-up hand, all from the same side, and
//   start  within rWindowMs before that, the opposite side was seen with the pinky not curled
//          (not "only the pinky up": in a spelled word the J grows out of the letter before it).
// Direction: a J turns from the palm side to the back of the hand. Raising a hand into the letter I
// often turns it the other way, so when the body tracker says which hand this is (f.side, "left" or
// "right", the signer's own), only the J direction counts. Without a body in view, either way counts.
function rolledJ(history, o) {
  const now = history[history.length - 1];
  if (!now || !Number.isFinite(now.face2cam)) return null;
  const tail = [];
  for (let i = history.length - 1; i >= 0 && now.t - history[i].t <= o.rEndMs; i--) tail.push(history[i]);
  if (tail.length < 2 || now.t - tail[tail.length - 1].t < o.rEndSpanMs) return null;
  if (!tail.every((f) => onlyFingerUp(f.fingers, "pinky", true))) return null;
  if (tail.filter((f) => onlyFingerUp(f.fingers, "pinky")).length < tail.length * o.rStrict) return null;
  const mean = tail.reduce((a, f) => a + f.face2cam, 0) / tail.length, side = Math.sign(mean);
  if (Math.abs(mean) < o.rPartEnd || !tail.every((f) => f.face2cam * side > 0)) return null;
  const full = Math.abs(mean) >= o.rEnd;
  const left = tail.filter((f) => f.side === "left").length, right = tail.filter((f) => f.side === "right").length;
  if (left !== right && side !== (left > right ? 1 : -1)) return null;
  const first = tail[tail.length - 1].t;
  for (let i = history.length - 1; i >= 0 && now.t - history[i].t <= o.rWindowMs; i--) {
    const f = history[i];
    if (f.t < first && f.face2cam * side < -(full ? o.rStart : o.rPartStart) && (full ? f.fingers[3] !== "C" : onlyFingerUp(f.fingers, "pinky") && !f.thumbOut)) {
      return { label: "J", finger: "pinky", onset: f.t, rolled: true };
    }
  }
  return null;
}

function findLetter(history, label, o) {
  const finger = LETTER_FINGER[label];
  const path = fingerPath(history, finger, o);
  if (path.length < 5) return null;
  const size = median(path.map((f) => f.palm2d));
  if (!(size > 0)) return null;
  // Try each possible starting frame, oldest first. The start must show the exact shape
  // with the thumb tucked in (so "Y" or "L" do not count as the start of J or Z).
  for (let i = 0; i + 4 < path.length; i++) {
    const start = path[i];
    if (!onlyFingerUp(start.fingers, finger) || start.thumbOut) continue;
    const part = path.slice(i);
    if (part.filter((f) => onlyFingerUp(f.fingers, finger)).length < part.length * o.strictShare) continue;
    const origin = start.tips[finger];
    const pts = part.map((f) => ({ x: (f.tips[finger].x - origin.x) / size, y: (f.tips[finger].y - origin.y) / size, t: f.t }));
    const hit = label === "J" ? isJ(pts, start.thumbX, o) : isZ(pts, o);
    if (hit) return { label, finger, onset: hit.onset };
  }
  return null;
}

// The newest stretch of frames where only `finger` is up (loosely). Frames with another shape
// are skipped if the gap they leave is short; a long gap or a fingertip jump ends the stretch.
function fingerPath(history, finger, o) {
  const end = history[history.length - 1];
  if (!end) return [];
  const path = [];
  let last = end.t;
  for (let i = history.length - 1; i >= 0; i--) {
    const f = history[i];
    if (end.t - f.t > o.windowMs || last - f.t > o.gapMs) break;
    if (!f.tips || !(f.palm2d > 0) || !onlyFingerUp(f.fingers, finger, true)) continue;
    const next = path[0];
    if (next) {
      const step = Math.hypot(next.tips[finger].x - f.tips[finger].x, next.tips[finger].y - f.tips[finger].y) / f.palm2d;
      if (step > o.jumpPalms * Math.max(1, (next.t - f.t) / 33)) break;
    }
    path.unshift(f);
    last = f.t;
  }
  return path;
}

// When the fingertip left its starting spot: the last frame before it moved `moved` palms away.
function onsetOf(pts, o) {
  const k = pts.findIndex((p) => Math.hypot(p.x, p.y) >= o.moved);
  return k < 0 ? null : pts[Math.max(0, k - 1)].t;
}

// J, in image directions (y grows downward). side: +1 or -1, the image direction of the thumb.
// thumbX near 0 (hand edge-on to the camera) means the thumb side is unknown: try both.
function isJ(pts, thumbX, o) {
  const onset = onsetOf(pts, o);
  const end = pts[pts.length - 1];
  if (onset === null || end.t - onset < o.minMs || end.t - onset > o.maxMs) return null;
  if (o.jStillMs > 0) {
    const k = pts.findIndex((p) => Math.hypot(p.x, p.y) >= (o.jStillPalms || o.moved));
    if (k < 1 || pts[k - 1].t - pts[0].t < o.jStillMs) return null;
  }
  const sides = Math.abs(thumbX) >= 0.4 ? [Math.sign(thumbX)] : [1, -1];
  // 1. The first point where the tip has dropped jDrop, mostly straight down.
  const k = pts.findIndex((p) => p.y >= o.jDrop && Math.abs(p.x) <= o.jSteep * p.y);
  if (k < 0) return null;
  // 2. The way down was one fairly straight stroke, not a wander that ended up lower.
  const bottom = pts[k], length = Math.hypot(bottom.x, bottom.y);
  for (let j = 0; j < k; j++) {
    if (Math.abs(pts[j].x * bottom.y - pts[j].y * bottom.x) / length > o.jWobble) return null;
  }
  // 3. The heading of the last stretch (at least 0.2 palms long).
  let q = pts.length - 2;
  while (q >= k && Math.hypot(end.x - pts[q].x, end.y - pts[q].y) < 0.2) q--;
  if (q < k) return null;
  const after = pts.slice(k);
  for (const side of sides) {
    const hook = side * (end.x - bottom.x);
    const turn = Math.atan2(side * (end.x - pts[q].x), end.y - pts[q].y) * 180 / Math.PI;
    // 4. The hook goes one way: it never swings back away from the thumb side, and never
    // climbs back above the point where the drop was reached.
    const oneWay = after.every((p) => side * (p.x - bottom.x) >= -o.jWobble && p.y >= bottom.y - o.jWobble);
    if (hook >= o.jHook && turn >= o.jTurnDeg && oneWay) return { onset };
  }
  return null;
}

// Z: split the path into sideways strokes, then check the last three:
// level across, back and clearly down, level across again (either starting direction, so a
// mirrored Z from a left-handed signer or a mirrored camera also counts).
function isZ(pts, o) {
  const marks = sidewaysStrokes(pts, o.zTurn);
  if (marks.length < 4) return null;
  const [a, b, c, d] = marks.slice(-4).map((i) => pts[i]);
  const end = pts[pts.length - 1];
  if (end.t - a.t < o.minMs || end.t - a.t > o.maxMs) return null;
  const s1 = { x: b.x - a.x, y: b.y - a.y }, s2 = { x: c.x - b.x, y: c.y - b.y }, s3 = { x: d.x - c.x, y: d.y - c.y };
  const ok = Math.abs(s1.x) >= o.zFirst && Math.abs(s1.y) <= o.zFlat * Math.abs(s1.x) &&
    Math.abs(s2.x) >= o.zDiagX && s2.y >= o.zDiagY && s2.y >= 0.4 * Math.abs(s2.x) &&
    Math.abs(s3.x) >= o.zLast && Math.abs(s3.y) <= o.zFlat * Math.abs(s3.x) &&
    s2.y - Math.max(Math.abs(s1.y), Math.abs(s3.y)) >= o.zDrop;
  return ok ? { onset: a.t } : null;
}

// Indexes where the sideways direction turns around by at least `turn`. The first mark is
// where the first stroke started, the last is the far end of the stroke still going.
function sidewaysStrokes(pts, turn) {
  const marks = [];
  let dir = 0, low = 0, high = 0, far = 0;
  for (let j = 1; j < pts.length; j++) {
    const x = pts[j].x;
    if (dir === 0) {
      if (x < pts[low].x) low = j;
      if (x > pts[high].x) high = j;
      if (x - pts[low].x >= turn) { dir = 1; marks.push(low); far = j; }
      else if (pts[high].x - x >= turn) { dir = -1; marks.push(high); far = j; }
    } else if ((x - pts[far].x) * dir >= 0) far = j;
    else if ((pts[far].x - x) * dir >= turn) { marks.push(far); dir = -dir; far = j; }
  }
  if (dir !== 0) marks.push(far);
  return marks;
}

function median(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
}

export function classifyMotion(history) {
  const end = history[history.length - 1];
  if (!end) return null;
  // Only use the continuous tail of a gesture, within the current 1.2-second window.
  const tail = (matches) => {
    let i = history.length;
    while (i > 0 && end.t - history[i - 1].t <= 1200 && matches(history[i - 1]) &&
        (i === history.length || history[i].t - history[i - 1].t <= 250)) i--;
    return history.slice(i);
  };
  const facePath = tail((frame) => frame.flat && frame.face);
  if (facePath.length >= 4) {
    const finish = end.face;
    for (const frame of facePath) {
      if (end.t - frame.t < 180) break;
      const start = frame.face;
      const away = Math.abs(finish.x) - Math.abs(start.x);
      if (start.forehead < 0.30 && away > 0.42 && Math.abs(finish.x) > 0.68 &&
          start.x * finish.x > -0.08 && Math.abs(finish.y - start.y) < 0.42) return "hello";
      if (Math.hypot(start.mouth.x, start.mouth.y) < 0.30 && finish.mouth.y > 0.55 &&
          finish.mouth.y - start.mouth.y > 0.40 && Math.abs(finish.x - start.x) < 0.48 &&
          finish.size > start.size * 1.12) return "thank you";
    }
  }

  const onBody = end.chest !== null;
  const wrist = (frame) => onBody ? frame.chest?.wrist : frame.face?.wrist;
  const fistPath = tail((frame) => {
    const p = wrist(frame);
    return (frame.label === "A" || frame.label === "S") && p &&
      Math.abs(p.x) < (onBody ? 0.95 : 1.45) && p.y > -0.12 && p.y < (onBody ? 0.95 : 1.75);
  });
  if (fistPath.length >= 5 && end.t - fistPath[0].t >= 360) {
    const threshold = onBody ? 0.13 : 0.22;
    const first = wrist(fistPath[0]);
    let extreme = first.y, direction = 0, strokes = 0;
    for (const frame of fistPath) {
      const p = wrist(frame);
      if (Math.abs(p.x - first.x) > threshold * 1.6) break;
      const delta = p.y - extreme;
      if (direction && delta * direction > 0) extreme = p.y;
      else if (Math.abs(delta) >= threshold) {
        direction = Math.sign(delta);
        extreme = p.y;
        if (++strokes >= 4) return "yes";
      }
    }
  }

  const gripPath = tail((frame) => frame.grip);
  if (end.grip?.closed && gripPath.length >= 4 && end.t - gripPath[0].t >= 220) {
    let open = false, snaps = 0;
    for (const { grip } of gripPath) {
      if (grip.open) open = true;
      if (open && grip.closed) { open = false; snaps++; }
    }
    if (snaps >= 2) return "no";
  }

  const chestPath = tail((frame) => frame.flat && frame.chest &&
    Math.abs(frame.chest.x) < 0.42 && Math.abs(frame.chest.y) < 0.40);
  if (chestPath.length >= 8 && end.t - chestPath[0].t >= 420 && makesChestCircle(chestPath)) return "please";
  return null;
}

function makesChestCircle(path) {
  const xs = path.map(({ chest }) => chest.x), ys = path.map(({ chest }) => chest.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const rx = (maxX - minX) / 2, ry = (maxY - minY) / 2;
  if (Math.min(rx, ry) < 0.09 || Math.max(rx, ry) > 0.26 || Math.max(rx, ry) / Math.min(rx, ry) > 1.8) return false;
  const cx = minX + rx, cy = minY + ry;
  let previous, positive = 0, negative = 0;
  for (const { chest } of path) {
    const x = (chest.x - cx) / rx, y = (chest.y - cy) / ry;
    if (Math.hypot(x, y) < 0.55) return false;
    const angle = Math.atan2(y, x);
    if (previous !== undefined) {
      const delta = Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
      if (Math.abs(delta) > Math.PI / 2) return false;
      positive += Math.max(delta, 0);
      negative += Math.max(-delta, 0);
    }
    previous = angle;
  }
  return Math.max(positive, negative) >= Math.PI * 1.8 && Math.min(positive, negative) < 0.65;
}

