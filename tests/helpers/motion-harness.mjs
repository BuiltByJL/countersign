// A repeatable test bench for the moving letters J and Z. Every path here is MADE UP
// (seeded random numbers), not a recording of a real person. It measures:
//   - false J / false Z: how many random hand movements in the I shape (or pointing shape)
//     are wrongly read as J (or Z): slow drift, fast wander, shaking;
//   - true J / true Z: how many made-up J and Z movements are read, at 15, 20 and 30 frames
//     a second, with tracking noise.
// Same seed, same numbers, every run. Run it on its own to print the table:
//   node tests/helpers/motion-harness.mjs
import { createPipeline } from "../../src/signs/pipeline.js";
import { createRecognizer } from "../../src/signs/recognizer.js";
import { pathToFileURL } from "node:url";
import { SHAPES, POINTING, mirror, seeded, handAt, thumbSideX, jPath, zPath } from "./fake-hand.mjs";

const PINKY = 20, INDEX = 8;

// Normal-ish noise from the seeded generator (sum of uniforms).
function gauss(random) {
  return (random() + random() + random() + random() - 2) * 0.866;
}

// Feeds a list of fingertip points to a fresh rules pipeline and returns the labels emitted.
// pts: [{x, y}] in palm lengths from `at`. dt: ms per frame. noise: tracker jitter of the whole
// hand, in palm lengths (standard deviation), added fresh on every frame.
export function runPath(makeHand, pts, { dt = 33, tipIndex = PINKY, size = 0.15, at = { x: 0.5, y: 0.35 },
    noise = 0, random = Math.random, pipeline = createPipeline({ recognizer: createRecognizer("rules") }) } = {}) {
  const emitted = [];
  let t = 0;
  for (const p of pts) {
    const tip = { x: at.x + (p.x + noise * gauss(random)) * size, y: at.y + (p.y + noise * gauss(random)) * size };
    const out = pipeline.handle({ hand: handAt(makeHand(), tip, size, tipIndex), worldHand: null, handedness: "Right",
      face: null, pose: null, aspect: 1, t });
    if (out.emitted) emitted.push(out.emitted.label);
    t += dt;
  }
  return emitted;
}

// ---------- random movements that are NOT a J or Z ----------
// All in palm lengths per second. seconds: how long the movement lasts.
export function randomMovement(kind, random, { fps = 30, seconds = 3 } = {}) {
  const n = Math.round(fps * seconds), dt = 1 / fps;
  const pts = [{ x: 0, y: 0 }];
  let x = 0, y = 0;
  if (kind === "shake") {
    // Shaking: back and forth 3 to 6 times a second, 0.15 to 0.5 palms each way, in a random direction.
    const hz = 3 + random() * 3, amp = 0.15 + random() * 0.35, a = random() * Math.PI, phase = random() * 6.28;
    const ox = Math.cos(a), oy = Math.sin(a);
    for (let i = 1; i < n; i++) {
      const s = amp * Math.sin(phase + 2 * Math.PI * hz * i * dt) - amp * Math.sin(phase);
      pts.push({ x: ox * s, y: oy * s });
    }
    return pts;
  }
  // Drift and wander: a velocity that changes smoothly (it keeps `keep` of itself each frame).
  // Its size is not fixed: the hand speeds up, slows down and sometimes almost stops, as hands do.
  const speed = kind === "drift" ? 0.4 + random() * 0.4 : 2.5 + random() * 2.5;   // average palms per second
  const keep = kind === "drift" ? 0.97 : 0.85;
  let vx = gauss(random), vy = gauss(random);
  for (let i = 1; i < n; i++) {
    vx = keep * vx + Math.sqrt(1 - keep * keep) * gauss(random);
    vy = keep * vy + Math.sqrt(1 - keep * keep) * gauss(random);
    // gauss() has a spread of about 1, so the average of |v| is about 1.25: scale to `speed`.
    x += vx * speed / 1.25 * dt; y += vy * speed / 1.25 * dt;
    pts.push({ x, y });
  }
  return pts;
}

// ---------- made-up J and Z movements with some variety ----------
function resampleTo(path, frames) {
  return Array.from({ length: frames }, (_, i) => {
    const u = (i / (frames - 1)) * (path.length - 1), a = Math.floor(u), b = Math.min(path.length - 1, a + 1), k = u - a;
    return { x: path[a].x + (path[b].x - path[a].x) * k, y: path[a].y + (path[b].y - path[a].y) * k };
  });
}
// Spreads `frames` frames along a path. ease: false = even speed (like the hand-made test paths),
// true = starts and ends slowly (a smooth "minimum jerk" speed curve, a common model of a
// reaching hand; NOT measured on signers).
function timeAlong(path, frames, ease) {
  if (!ease) return resampleTo(path, frames);
  const fine = resampleTo(path, 400);
  return Array.from({ length: frames }, (_, i) => {
    const u = i / (frames - 1), s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5;
    return fine[Math.round(s * (fine.length - 1))];
  });
}
// A J: a still hold of holdMs (default 0.1 to 0.3 s), then a hook of random size lasting 0.4 to 1.2 s.
// tiltDeg: the whole J is turned by up to this many degrees either way (a camera or a wrist
// that is not quite upright).
export function randomJ(random, { fps = 30, side = 1, holdMs = [100, 300], ease = false, tiltDeg = 0 } = {}) {
  const hold = Math.round(fps * (holdMs[0] + random() * (holdMs[1] - holdMs[0])) / 1000);
  const secs = 0.4 + random() * 0.8;
  const drop = 0.8 + random() * 0.4, radius = 0.28 + random() * 0.15, sweep = 105 + random() * 35;
  const a = (random() * 2 - 1) * tiltDeg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  const path = timeAlong(jPath(side, 60, drop, radius, sweep), Math.max(6, Math.round(fps * secs)), ease)
    .map((p) => ({ x: p.x * c - p.y * sn, y: p.x * sn + p.y * c }));
  return [...Array.from({ length: hold }, () => ({ x: 0, y: 0 })), ...path];
}
export function randomZ(random, { fps = 30, dir = 1 } = {}) {
  const hold = Math.round(fps * (0.1 + random() * 0.2));
  const secs = 0.5 + random() * 0.9;
  const width = 1.0 + random() * 0.4, height = 0.8 + random() * 0.4;
  const path = resampleTo(zPath(dir, 60, width, height), Math.max(9, Math.round(fps * secs)));
  return [...Array.from({ length: hold }, () => ({ x: 0, y: 0 })), ...path];
}

// ---------- the measurements ----------
// Each returns how many of `count` runs produced the letter.
export function falseRate(letter, kind, { seed = 1, count = 100, fps = 30, noise = 0.03 } = {}) {
  const random = seeded(seed);
  const hand = letter === "J" ? SHAPES.I : POINTING, tipIndex = letter === "J" ? PINKY : INDEX;
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const left = random() < 0.5;
    const make = left ? () => mirror(hand()) : hand;
    const out = runPath(make, randomMovement(kind, random, { fps }), { dt: 1000 / fps, tipIndex, noise, random });
    if (out.includes(letter)) hits++;
  }
  return hits;
}
export function trueRate(letter, { seed = 1, count = 100, fps = 30, noise = 0.03, holdMs, ease, tiltDeg } = {}) {
  const random = seeded(seed);
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const left = random() < 0.5;
    let out;
    if (letter === "J") {
      const make = left ? () => mirror(SHAPES.I()) : SHAPES.I;
      out = runPath(make, randomJ(random, { fps, side: thumbSideX(make()), holdMs, ease, tiltDeg }), { dt: 1000 / fps, noise, random });
    } else {
      const make = left ? () => mirror(POINTING()) : POINTING;
      out = runPath(make, randomZ(random, { fps, dir: left ? -1 : 1 }), { dt: 1000 / fps, tipIndex: INDEX, noise, random });
    }
    if (out.includes(letter)) hits++;
  }
  return hits;
}

// The table in the Dec 10, 2026 report: one row per seed, 100 runs per cell.
// True J: hold 0 to 0.2 s, tilt up to 15 degrees, noise 0.05 palm (and a heavy-noise column, 0.1).
// To see the old thresholds: node tests/helpers/motion-harness.mjs 100 old
export function table({ count = 100, seeds = [1, 2, 3] } = {}) {
  const rows = [];
  const j = { holdMs: [0, 200], tiltDeg: 15 };
  for (const seed of seeds) {
    const row = { seed };
    for (const kind of ["drift", "wander", "shake"]) {
      row["falseJ " + kind] = falseRate("J", kind, { seed, count });
      row["falseZ " + kind] = falseRate("Z", kind, { seed, count });
    }
    for (const fps of [15, 20, 30]) {
      row["trueJ " + fps] = trueRate("J", { seed, count, fps, noise: 0.05, ...j });
      row["trueZ " + fps] = trueRate("Z", { seed, count, fps, noise: 0.05 });
    }
    row["trueJ 15 heavy noise"] = trueRate("J", { seed, count, fps: 15, noise: 0.1, ...j });
    row["trueJ 30 heavy noise"] = trueRate("J", { seed, count, fps: 30, noise: 0.1, ...j });
    rows.push(row);
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[3] === "old") {
    const { LETTER_MOTION } = await import("../../src/signs/motion.js");
    Object.assign(LETTER_MOTION, { jSteep: 0.6, jWobble: 0.2 });
  }
  console.table(table({ count: Number(process.argv[2]) || 100 }));
}
