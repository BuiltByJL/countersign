import { test } from "node:test";
import assert from "node:assert/strict";
import { features, featuresWorld, shapeDistance, handShape } from "../src/signs/hand-shape.js";
import { classifyBuiltIn, RULE_LABELS } from "../src/signs/rules.js";
import { classifyMotion } from "../src/signs/motion.js";
import { classifyKnn } from "../src/signs/knn.js";
import { SHAPES, fakeHand, mirror, rotate, place, seeded } from "./helpers/fake-hand.mjs";

test("rules read each made-up hand shape", () => {
  for (const [label, make] of Object.entries(SHAPES)) assert.equal(classifyBuiltIn(make()), label, label);
});

test("rules give the same answer for a left hand, a turned hand and a small far-away hand", () => {
  for (const [label, make] of Object.entries(SHAPES)) {
    assert.equal(classifyBuiltIn(mirror(make())), label, label + " mirrored");
    assert.equal(classifyBuiltIn(rotate(make(), 35)), label, label + " turned 35");
    assert.equal(classifyBuiltIn(rotate(make(), -80)), label, label + " turned -80");
    assert.equal(classifyBuiltIn(place(make(), 0.12, 0.7, 0.3)), label, label + " small");
  }
});

test("rules stay quiet on things that are not a known shape", () => {
  const random = seeded(7);
  const noise = Array.from({ length: 21 }, () => ({ x: random(), y: random(), z: random() }));
  assert.equal(classifyBuiltIn(noise), null);
  assert.equal(classifyBuiltIn(null), null);
  assert.equal(classifyBuiltIn([]), null);
  assert.equal(classifyBuiltIn(Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))), null);
  assert.equal(classifyBuiltIn(fakeHand("CECC", "folded")), null);   // middle finger only: not in the list
});

test("every label the rules return is in RULE_LABELS", () => {
  for (const label of Object.keys(SHAPES)) assert.ok(RULE_LABELS.includes(label), label);
  assert.equal(RULE_LABELS.length, 18);
});

test("handShape reports which fingers are up", () => {
  assert.equal(handShape(fakeHand("ECCE", "out")).fingers, "ECCE");
  assert.equal(handShape(fakeHand("CCCC", "up")).fingers, "CCCC");
  assert.equal(handShape([{ x: 0, y: 0, z: 0 }]), null);
});

test("features ignore where the hand is and how big it is", () => {
  const a = features(SHAPES.L()), b = features(place(SHAPES.L(), 0.1, 0.8, 0.2));
  assert.equal(a.length, 63);
  assert.ok(shapeDistance(a, b) < 1e-9);
  assert.ok(shapeDistance(a, features(SHAPES.B())) > 0.3);
});

test("featuresWorld makes a left hand look like a right hand", () => {
  const right = featuresWorld(SHAPES.Y(), "Right"), left = featuresWorld(mirror(SHAPES.Y()), "Left");
  assert.ok(shapeDistance(right, left) < 1e-9);
  assert.ok(shapeDistance(right, featuresWorld(mirror(SHAPES.Y()), "Right")) > 0.3);
});

test("nearest-neighbor matcher: votes, distance limit, empty cases", () => {
  const samples = [];
  for (const label of ["L", "B", "Y"]) {
    for (let i = 0; i < 4; i++) samples.push({ w: label, v: features(rotate(SHAPES[label](), i * 2)) });
  }
  assert.equal(classifyKnn(features(SHAPES.L()), samples).label, "L");
  assert.equal(classifyKnn(features(rotate(SHAPES.Y(), 3)), samples).label, "Y");
  assert.equal(classifyKnn(features(SHAPES.V()), samples, { limit: 0.1 }), null);     // nothing close enough
  assert.equal(classifyKnn(features(SHAPES.L()), []), null);
  assert.equal(classifyKnn(null, samples), null);
  // Two close samples are not enough when three votes are needed and more samples exist.
  const thin = [...samples.filter((s) => s.w !== "L"), ...samples.filter((s) => s.w === "L").slice(0, 2)];
  assert.equal(classifyKnn(features(SHAPES.L()), thin, { limit: 0.2 }), null);
  // A single saved sample can still match (the vote floor drops to the sample count).
  assert.equal(classifyKnn(features(SHAPES.L()), [samples[0]]).label, "L");
});

// ---- motion signs, tested on the motion history the camera loop would build ----
const still = { face: null, chest: null, grip: null, flat: false, label: null };

test("motion: yes is a fist bobbing up and down", () => {
  const history = [];
  for (let i = 0; i < 12; i++) {
    history.push({ ...still, t: i * 60, label: "S", chest: { x: 0, y: 0.2, wrist: { x: 0.1, y: i % 2 ? 0.55 : 0.3 } } });
  }
  assert.equal(classifyMotion(history), "yes");
  const held = history.map((f) => ({ ...f, chest: { ...f.chest, wrist: { x: 0.1, y: 0.4 } } }));
  assert.equal(classifyMotion(held), null);
});

test("motion: no is two fingers snapping shut on the thumb twice", () => {
  const open = { open: true, closed: false }, closed = { open: false, closed: true };
  const history = [open, open, closed, open, open, closed].map((grip, i) => ({ ...still, t: i * 70, grip }));
  assert.equal(classifyMotion(history), "no");
  assert.equal(classifyMotion(history.slice(0, 3)), null);   // one snap is not enough
});

test("motion: hello is a flat hand moving out from the forehead", () => {
  const history = [];
  for (let i = 0; i < 8; i++) {
    const x = 0.2 + i * 0.1;
    history.push({ ...still, t: i * 50, flat: true,
      face: { x, y: -0.5, forehead: i === 0 ? 0.2 : 0.2 + i * 0.1, mouth: { x, y: -1 }, wrist: { x, y: 0 }, size: 1 } });
  }
  assert.equal(classifyMotion(history), "hello");
});

test("motion: thank you is a flat hand moving down and toward the camera from the mouth", () => {
  const history = [];
  for (let i = 0; i < 8; i++) {
    history.push({ ...still, t: i * 50, flat: true,
      face: { x: 0.05, y: 0.3 + i * 0.1, forehead: 0.9, mouth: { x: 0.05, y: 0.1 + i * 0.1 }, wrist: { x: 0, y: 1 }, size: 1 + i * 0.05 } });
  }
  assert.equal(classifyMotion(history), "thank you");
});

test("motion: please is a flat hand circling on the chest", () => {
  const circle = (turns) => Array.from({ length: 16 }, (_, i) => {
    const a = turns * 2 * Math.PI * i / 15;
    return { ...still, t: i * 40, flat: true, chest: { x: 0.15 * Math.cos(a), y: 0.15 * Math.sin(a), wrist: { x: 0, y: 2 } } };
  });
  assert.equal(classifyMotion(circle(1)), "please");
  assert.equal(classifyMotion(circle(0.4)), null);            // less than a full circle
});

test("motion: no frames and still frames give nothing", () => {
  assert.equal(classifyMotion([]), null);
  assert.equal(classifyMotion(Array.from({ length: 10 }, (_, i) => ({ ...still, t: i * 50 }))), null);
});

import { featuresCanonical, featuresFor } from "../src/signs/hand-shape.js";

test("canonical features do not change when the hand turns, moves, shrinks or is the other hand", () => {
  const base = featuresCanonical(SHAPES.V(), "Right");
  assert.equal(base.length, 63);
  assert.ok(shapeDistance(base, featuresCanonical(rotate(SHAPES.V(), 70), "Right")) < 1e-9);
  assert.ok(shapeDistance(base, featuresCanonical(place(SHAPES.V(), 0.1, 3, -2), "Right")) < 1e-9);
  assert.ok(shapeDistance(base, featuresCanonical(mirror(SHAPES.V()), "Left")) < 1e-9);
  assert.ok(shapeDistance(base, featuresCanonical(SHAPES.U(), "Right")) > 0.02);
});

test("with a direction weight, a turned hand is a different shape", () => {
  const up = featuresCanonical(SHAPES.V(), "Right", 1), down = featuresCanonical(rotate(SHAPES.V(), 180), "Right", 1);
  assert.equal(up.length, 69);
  assert.ok(shapeDistance(up, down) > 0.05);
  assert.deepEqual(featuresFor({ kind: "canonical", orientWeight: 1 }, SHAPES.V(), "Right"), up);
  assert.deepEqual(featuresFor(undefined, SHAPES.V(), "Right"), featuresWorld(SHAPES.V(), "Right"));
});

test("the fitted reader still reads the held signs that are not letters", async () => {
  const { createRecognizer } = await import("../src/signs/recognizer.js");
  const reader = createRecognizer("knn", { samples: [{ w: "V", v: featuresFor(undefined, SHAPES.V(), "Right") }], limit: 0.2 });
  await reader.ready();
  const frame = (pts) => ({ hand: pts, worldHand: pts, handedness: "Right", t: 0 });
  assert.equal(reader.read(frame(SHAPES["I love you"]())).label, "I love you");
  assert.equal(reader.read(frame(SHAPES.V())).label, "V");
});
