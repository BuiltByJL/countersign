// A repeatable bench for double letters (double-letter.js). Every movement here is MADE UP
// (seeded random numbers), not a recording of a real person. It measures:
//   - false doubles: a held letter (L, Y or A) with tracker shake, slow drift, fast wander or
//     shaking, 3 seconds each: how many runs typed the letter more than once;
//   - true doubles: the letter, a hop of 0.3 to 1.2 palms in a random direction lasting
//     0.1 to 0.35 s, then the letter again: how many runs typed it exactly twice;
// with double letters on and off. Same seed, same numbers, every run:
//   node tests/helpers/double-bench.mjs
import { createPipeline } from "../../src/signs/pipeline.js";
import { createRecognizer } from "../../src/signs/recognizer.js";
import { pathToFileURL } from "node:url";
import { SHAPES, seeded, handAt } from "./fake-hand.mjs";
import { randomMovement } from "./motion-harness.mjs";

const gauss = (random) => (random() + random() + random() + random() - 2) * 0.866;
const LETTERS = ["L", "Y", "A"];

function run(letter, pts, { fps, noise, random, doubleLetters }) {
  const pipeline = createPipeline({ recognizer: createRecognizer("rules"), doubleLetters });
  const size = 0.15, at = { x: 0.5, y: 0.45 }, dt = 1000 / fps;
  let t = 0, count = 0;
  for (const p of pts) {
    const tip = { x: at.x + (p.x + noise * gauss(random)) * size, y: at.y + (p.y + noise * gauss(random)) * size };
    const out = pipeline.handle({ hand: handAt(SHAPES[letter](), tip, size), worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t });
    if (out.emitted?.label === letter) count++;
    t += dt;
  }
  return count;
}

// A still hold, a quick hop, a still hold. Hop: 0.3 to 1.2 palms, 0.1 to 0.35 s, eased.
function hopPath(random, fps) {
  const hold = Math.round(fps * 0.8), dist = 0.3 + random() * 0.9, secs = 0.1 + random() * 0.25, a = random() * 2 * Math.PI;
  const steps = Math.max(2, Math.round(fps * secs));
  const pts = Array.from({ length: hold }, () => ({ x: 0, y: 0 }));
  for (let i = 1; i <= steps; i++) {
    const u = i / steps, s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5;
    pts.push({ x: Math.cos(a) * dist * s, y: Math.sin(a) * dist * s });
  }
  for (let i = 0; i < hold; i++) pts.push({ x: Math.cos(a) * dist, y: Math.sin(a) * dist });
  return pts;
}

export function falseDoubles(kind, { seed = 1, count = 100, fps = 30, noise = 0.03, doubleLetters = true } = {}) {
  const random = seeded(seed);
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const letter = LETTERS[i % LETTERS.length];
    const pts = kind === "still" ? Array.from({ length: fps * 3 }, () => ({ x: 0, y: 0 })) : randomMovement(kind, random, { fps });
    if (run(letter, pts, { fps, noise, random, doubleLetters }) > 1) hits++;
  }
  return hits;
}

export function trueDoubles({ seed = 1, count = 100, fps = 30, noise = 0.03, doubleLetters = true } = {}) {
  const random = seeded(seed);
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const letter = LETTERS[i % LETTERS.length];
    if (run(letter, hopPath(random, fps), { fps, noise, random, doubleLetters }) === 2) hits++;
  }
  return hits;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = Number(process.argv[2]) || 100;
  console.log(`Double letters, made-up movements, ${count} runs each (L, Y, A in turn), tracker shake 0.03 palm unless said`);
  for (const on of [false, true]) {
    const row = [`doubles ${on ? "ON " : "OFF"}`];
    for (const kind of ["still", "drift", "shake", "wander"]) row.push(`false ${kind} ${falseDoubles(kind, { count, doubleLetters: on })}`);
    row.push(`false still (shake 0.08) ${falseDoubles("still", { count, noise: 0.08, doubleLetters: on })}`);
    for (const fps of [15, 20, 30]) row.push(`true @${fps}fps ${trueDoubles({ count, fps, doubleLetters: on })}`);
    console.log(row.join(" | "));
  }
}
