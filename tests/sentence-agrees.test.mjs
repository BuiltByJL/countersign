// End to end: hand points -> sign pipeline -> sentence builder, the way the page shows signing by default
// ("Whole sentence"). The sentence must show the same letters as the pipeline's own caption.
// Added Dec 11 after a J fix passed the caption-builder tests but still showed "IJ" in the sentence view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPipeline } from "../src/signs/pipeline.js";
import { createRecognizer } from "../src/signs/recognizer.js";
import { createSentenceBuilder } from "../src/signs/sentence.js";
import { runPath, randomJ, randomMovement } from "./helpers/motion-harness.mjs";
import { SHAPES, mirror, seeded, thumbSideX } from "./helpers/fake-hand.mjs";

function compare(kind, seed, runs = 60, fps = 30) {
  const random = seeded(seed);
  const mismatches = [];
  for (let i = 0; i < runs; i++) {
    const left = random() < 0.5;
    const make = left ? () => mirror(SHAPES.I()) : SHAPES.I;
    const pts = kind === "J"
      ? randomJ(random, { fps, side: thumbSideX(make()), holdMs: [500, 1000], tiltDeg: 15 })
      : [...Array.from({ length: 20 }, () => ({ x: 0, y: 0 })), ...randomMovement("wander", random, { fps })];
    const inner = createPipeline({ recognizer: createRecognizer("rules"), doubleLetters: true });
    const sentence = createSentenceBuilder({ now: () => 0 });
    const pipeline = { handle(frame) { const out = inner.handle(frame); if (out.emitted) sentence.sign(out.emitted); return out; } };
    runPath(make, pts, { dt: 1000 / fps, tipIndex: 20, noise: 0.05, random, pipeline });
    if (sentence.text() !== inner.text()) mismatches.push(`${inner.text()} vs ${sentence.text()}`);
  }
  return mismatches;
}

for (const kind of ["J", "wander"]) {
  test(`with double letters on, the sentence view matches the caption: ${kind} with the I shape, 3 seeds x 60`, () => {
    for (const seed of [1, 2, 3]) assert.deepEqual(compare(kind, seed), [], `seed ${seed}`);
  });
}

test("and a drawn J from a held I reads J in the sentence view at least 95 times in 100", () => {
  const random = seeded(7);
  let j = 0;
  for (let i = 0; i < 100; i++) {
    const make = random() < 0.5 ? () => mirror(SHAPES.I()) : SHAPES.I;
    const inner = createPipeline({ recognizer: createRecognizer("rules"), doubleLetters: true });
    const sentence = createSentenceBuilder({ now: () => 0 });
    const pipeline = { handle(frame) { const out = inner.handle(frame); if (out.emitted) sentence.sign(out.emitted); return out; } };
    runPath(make, randomJ(random, { fps: 30, side: thumbSideX(make()), holdMs: [500, 1000], tiltDeg: 15 }),
      { dt: 1000 / 30, tipIndex: 20, noise: 0.05, random, pipeline });
    if (sentence.text() === "J") j++;
  }
  assert.ok(j >= 95, `J ${j}/100`);
});
