import { test } from "node:test";
import assert from "node:assert/strict";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { createRecognizer, RECOGNIZERS, shapePoints } from "../src/signs/recognizer.js";
import { createPipeline } from "../src/signs/pipeline.js";
import { features, featuresWorld } from "../src/signs/hand-shape.js";
import { SHAPES, mirror, place, rotate } from "./helpers/fake-hand.mjs";

const letter = (label) => ({ label, kind: "letter" });
const nothing = { label: null, kind: null };
// Feed the same guess for n frames, 33 ms apart. Returns everything emitted and the end time.
function hold(builder, guess, frames, t0) {
  const emitted = [];
  let t = t0, live = null;
  for (let i = 0; i < frames; i++, t += 33) {
    const out = builder.push(guess, t);
    live = out.live;
    if (out.emitted) emitted.push(out.emitted);
  }
  return { emitted, t, live };
}

test("a guess counts only after it stays the same for 10 frames", () => {
  const b = createCaptionBuilder();
  assert.deepEqual(hold(b, letter("L"), 9, 0).emitted, []);
  assert.equal(b.text(), "");
  const next = hold(b, letter("L"), 1, 300);
  assert.deepEqual(next.emitted, [{ label: "L", joinLetter: false }]);
  assert.equal(next.live, "L");
});

test("a flickering guess never counts", () => {
  const b = createCaptionBuilder();
  for (let i = 0; i < 60; i++) b.push(letter(i % 2 ? "U" : "V"), i * 33);
  assert.equal(b.text(), "");
});

test("holding a letter does not repeat it", () => {
  const b = createCaptionBuilder();
  assert.equal(hold(b, letter("B"), 100, 0).emitted.length, 1);
  assert.equal(b.text(), "B");
});

test("letters shown close together join into one word", () => {
  const b = createCaptionBuilder();
  let t = hold(b, letter("L"), 12, 0).t;
  t = hold(b, nothing, 5, t).t;
  t = hold(b, letter("O"), 12, t).t;
  t = hold(b, letter("L"), 12, t).t;
  assert.equal(b.text(), "LOL");
  assert.deepEqual(b.words, ["LOL"]);
});

test("a pause of 1.5 seconds or more starts a new word", () => {
  const b = createCaptionBuilder();
  const t = hold(b, letter("A"), 12, 0).t;
  hold(b, nothing, 12, t);
  hold(b, letter("B"), 12, t + 2000);
  assert.deepEqual(b.words, ["A", "B"]);
});

test("the same letter twice needs the hand to drop in between", () => {
  const b = createCaptionBuilder();
  let t = hold(b, letter("L"), 12, 0).t;
  t = hold(b, nothing, 12, t).t;
  hold(b, letter("L"), 12, t);
  assert.equal(b.text(), "LL");
});

test("held shapes are whole words and never join", () => {
  const b = createCaptionBuilder();
  let t = hold(b, letter("Y"), 12, 0).t;
  t = hold(b, { label: "I love you", kind: "shape" }, 12, t).t;
  hold(b, letter("A"), 12, t);
  assert.deepEqual(b.words, ["Y", "I love you", "A"]);
});

test("a taught sign repeats only after 2.5 seconds", () => {
  const b = createCaptionBuilder();
  const taught = { label: "coffee", kind: "taught" };
  let t = hold(b, taught, 12, 0).t;
  t = hold(b, nothing, 3, t).t;
  hold(b, taught, 12, t);
  assert.deepEqual(b.words, ["coffee"]);
  hold(b, nothing, 3, 4000);
  hold(b, taught, 12, 4200);
  assert.deepEqual(b.words, ["coffee", "coffee"]);
});

test("a motion sign is its own word, and the shape left on screen is not re-read", () => {
  const b = createCaptionBuilder();
  let t = hold(b, letter("B"), 12, 0).t;
  assert.deepEqual(b.motion("hello", t, "B"), { label: "hello", joinLetter: false });
  hold(b, letter("B"), 30, t + 33);
  assert.deepEqual(b.words, ["B", "hello"]);
});

test("clear empties the words, reset keeps them", () => {
  const b = createCaptionBuilder();
  hold(b, letter("A"), 12, 0);
  b.reset();
  assert.equal(b.text(), "A");
  b.clear();
  assert.equal(b.text(), "");
  assert.deepEqual(hold(b, letter("V"), 12, 5000).emitted, [{ label: "V", joinLetter: false }]);
});

// ---------- readers ----------
const frameOf = (hand, extra = {}) => ({ hand, worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t: 0, ...extra });

test("the registry lists three readers and refuses unknown names", () => {
  assert.deepEqual(RECOGNIZERS, ["rules", "knn", "remote"]);
  assert.throws(() => createRecognizer("magic"), /Unknown sign reader/);
});

test("rules reader: guess shape, and nothing without a hand", async () => {
  const reader = createRecognizer("rules");
  await reader.ready();
  assert.deepEqual(reader.read(frameOf(SHAPES.L())), { label: "L", kind: "letter", confidence: null, source: "rules" });
  assert.equal(reader.read(frameOf(SHAPES["I love you"]())).kind, "shape");
  assert.equal(reader.read(frameOf(null)).label, null);
});

test("rules reader corrects for a wide camera frame", () => {
  // In a 16:9 frame, image y is squeezed compared to x. aspect = height / width.
  const aspect = 9 / 16;
  const squeezed = place(SHAPES.V(), 0.2).map((p) => ({ ...p, y: p.y / aspect }));
  assert.equal(createRecognizer("rules").read(frameOf(squeezed, { aspect })).label, "V");
  assert.equal(shapePoints(frameOf(null)), null);
});

test("fitted reader: matches saved shapes, either hand, with a confidence", async () => {
  const samples = [];
  for (const label of ["A", "L", "V", "Y"]) {
    for (let i = -2; i <= 2; i++) samples.push({ w: label, v: featuresWorld(rotate(SHAPES[label](), i * 3), "Right") });
  }
  const reader = createRecognizer("knn", { samples, limit: 0.2 });
  await reader.ready();
  const right = reader.read(frameOf(SHAPES.V(), { worldHand: SHAPES.V() }));
  assert.equal(right.label, "V");
  assert.equal(right.source, "knn");
  assert.ok(right.confidence > 0.9 && right.confidence <= 1);
  const left = reader.read(frameOf(mirror(SHAPES.L()), { worldHand: mirror(SHAPES.L()), handedness: "Left" }));
  assert.equal(left.label, "L");
  assert.equal(reader.read(frameOf(SHAPES.B(), { worldHand: SHAPES.B() })).label, null);   // B was never saved, and is too far at this limit
  assert.equal(reader.read(frameOf(null)).label, null);
});

test("fitted reader loads its file, and says so when the file is missing", async () => {
  const model = { limit: 0.45, k: 3, minVotes: 2, samples: [1, 2, 3].map(() => ({ w: "Y", v: featuresWorld(SHAPES.Y(), "Right") })) };
  const ok = createRecognizer("knn", { url: "m.json", fetchImpl: async () => new Response(JSON.stringify(model)) });
  assert.equal(ok.read(frameOf(SHAPES.Y())).label, null);   // not loaded yet
  await ok.ready();
  assert.equal(ok.read(frameOf(SHAPES.Y(), { worldHand: SHAPES.Y() })).label, "Y");
  const missing = createRecognizer("knn", { fetchImpl: async () => new Response("", { status: 404 }) });
  await assert.rejects(missing.ready(), { message: "The file for the \"Trained on photos\" reader could not be loaded." });
});

test("remote reader: checks the back end, sends a frame, reuses the answer, and is rate limited", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url === "/api/health") return new Response(JSON.stringify({ ok: true, model: { configured: true, name: "vlm" } }));
    return new Response(JSON.stringify({ label: "C", confidence: null, source: "remote:vlm", ms: 5 }));
  };
  const reader = createRecognizer("remote", { fetchImpl, everyMs: 700 });
  await reader.ready();
  const frame = (t) => frameOf(SHAPES.B(), { t, image: () => "data:image/jpeg;base64,AAAA" });
  assert.equal(reader.read(frame(0)).label, null);            // answer not back yet
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(reader.read(frame(100)).label, "C");
  reader.read(frame(200));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls.filter((c) => c.url === "/api/recognize").length, 1);   // still inside 700 ms
  reader.read(frame(900));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls.filter((c) => c.url === "/api/recognize").length, 2);
  assert.equal(JSON.parse(calls.at(-1).init.body).image, "data:image/jpeg;base64,AAAA");
  assert.equal(reader.read(frameOf(null, { t: 1000 })).label, null);         // no hand, no guess
});

test("remote reader: clear errors when there is no back end or no model", async () => {
  // Plain words a customer or staff member can read: "server" and "reader", not "back end" or "model".
  const none = createRecognizer("remote", { fetchImpl: async () => { throw new Error("offline"); } });
  await assert.rejects(none.ready(), { message: "No server is running, so the remote reader is not available." });
  const unset = createRecognizer("remote", { fetchImpl: async () => new Response(JSON.stringify({ ok: true, model: { configured: false } })) });
  await assert.rejects(unset.ready(), { message: "The server this page came from has no remote reader set up." });
  const failing = createRecognizer("remote", { fetchImpl: async () => new Response(JSON.stringify({ error: "x", message: "The remote model did not answer." }), { status: 502 }) });
  failing.read(frameOf(SHAPES.B(), { t: 0, image: () => "data:image/jpeg;base64,AAAA" }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(failing.error, "The remote model did not answer.");
  assert.equal(failing.read(frameOf(SHAPES.B(), { t: 10 })).label, null);
});

// ---------- the whole path: hand points in, words out ----------
function run(pipeline, hand, frames, t0, extra = {}) {
  const emitted = [];
  let t = t0;
  for (let i = 0; i < frames; i++, t += 33) {
    const out = pipeline.handle(frameOf(hand, { t, ...extra }));
    if (out.emitted) emitted.push(out.emitted.label);
  }
  return { emitted, t };
}

test("pipeline: fingerspelled letters become a word", () => {
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  let t = run(p, SHAPES.L(), 12, 0).t;
  t = run(p, null, 4, t).t;
  t = run(p, SHAPES.A(), 12, t).t;
  t = run(p, null, 4, t).t;
  run(p, SHAPES.B(), 12, t);
  assert.equal(p.text(), "LAB");
});

test("pipeline: a taught sign wins over the built-in letter", () => {
  const taught = [0, 1, 2].map(() => ({ w: "coffee", v: features(SHAPES.Y()) }));
  const p = createPipeline({ recognizer: createRecognizer("rules"), taughtSamples: () => taught });
  run(p, SHAPES.Y(), 12, 0);
  assert.equal(p.text(), "coffee");
});

test("pipeline: built-in shapes can be switched off, taught signs still work", () => {
  const taught = [0, 1, 2].map(() => ({ w: "milk", v: features(SHAPES.B()) }));
  const p = createPipeline({ recognizer: createRecognizer("rules"), builtIn: () => false, taughtSamples: () => taught });
  run(p, SHAPES.L(), 12, 0);
  assert.equal(p.text(), "");
  run(p, SHAPES.B(), 12, 1000);
  assert.equal(p.text(), "milk");
});

test("pipeline: no hand gives no words and no crash; the reader can be swapped", () => {
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  assert.deepEqual(run(p, null, 30, 0).emitted, []);
  p.setRecognizer(createRecognizer("knn", { samples: [0, 1, 2].map(() => ({ w: "Z", v: featuresWorld(SHAPES.L(), "Right") })) }));
  run(p, SHAPES.L(), 12, 2000, { worldHand: SHAPES.L() });
  assert.equal(p.text(), "Z");
  p.clear();
  assert.equal(p.text(), "");
});
