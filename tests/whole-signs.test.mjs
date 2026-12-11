// Tests for the pure parts of the whole-sign reader (src/signs/whole-signs.js).
// No browser, no runtime: frame layout, left/right, missing parts, windowing, scores, labels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  FACE_POINTS, HAND_POINTS, POSE_POINTS, POINTS_PER_FRAME, LAYOUT, MAX_FRAMES,
  sideFromLabel, assignHandSides, frameArray, stackFrames, wristsOf,
  toProbabilities, topSigns, labelsFromMap, displayWord, pickSuggestions,
  createSignSegmenter, findInputShape, withFrameCount, SUGGEST_THRESHOLD
} from "../src/signs/whole-signs.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pt = (x, y, z = 0) => ({ x, y, z });
const hand = (x, y) => Array.from({ length: 21 }, (_, i) => pt(x + i * 0.001, y + i * 0.001, i * 0.01));
const pose = (lx, ly, rx, ry) => Array.from({ length: 33 }, (_, i) =>
  i === 15 ? pt(lx, ly) : i === 16 ? pt(rx, ry) : pt(0.5, 0.5 + i * 0.001));
const face = (n = 478) => Array.from({ length: n }, (_, i) => pt(i / 1000, 0.2, -i / 10000));
const at = (arr, point) => [arr[point * 3], arr[point * 3 + 1], arr[point * 3 + 2]];

// ---------- layout ----------
test("layout: 543 points in the order face 468, left hand 21, pose 33, right hand 21", () => {
  assert.equal(FACE_POINTS + HAND_POINTS + POSE_POINTS + HAND_POINTS, POINTS_PER_FRAME);
  assert.equal(POINTS_PER_FRAME, 543);
  assert.deepEqual(LAYOUT, { face: 0, leftHand: 468, pose: 489, rightHand: 522 });
  assert.equal(MAX_FRAMES, 384);
});

test("frameArray puts each part at its offset, with x, y, z per point", () => {
  const left = hand(0.7, 0.6), right = hand(0.3, 0.6), body = pose(0.7, 0.6, 0.3, 0.6), mesh = face();
  const a = frameArray({ face: mesh, leftHand: left, rightHand: right, pose: body });
  assert.ok(a instanceof Float32Array);
  assert.equal(a.length, 543 * 3);
  assert.deepEqual(at(a, 0), [mesh[0].x, mesh[0].y, mesh[0].z].map(Math.fround));
  assert.deepEqual(at(a, 467), [mesh[467].x, mesh[467].y, mesh[467].z].map(Math.fround));
  assert.deepEqual(at(a, 468), [left[0].x, left[0].y, left[0].z].map(Math.fround));      // left wrist
  assert.deepEqual(at(a, 488), [left[20].x, left[20].y, left[20].z].map(Math.fround));
  assert.deepEqual(at(a, 489 + 15), [0.7, 0.6, 0].map(Math.fround));                       // pose left wrist
  assert.deepEqual(at(a, 522), [right[0].x, right[0].y, right[0].z].map(Math.fround));   // right wrist
  assert.deepEqual(at(a, 542), [right[20].x, right[20].y, right[20].z].map(Math.fround));
});

test("frameArray keeps only the first 468 face points (the face tracker gives 478 with the irises)", () => {
  const mesh = face(478);
  const a = frameArray({ face: mesh });
  assert.deepEqual(at(a, 467), [mesh[467].x, mesh[467].y, mesh[467].z].map(Math.fround));
  // point 468 is the left hand slot, not iris point 468 of the face
  assert.ok(Number.isNaN(a[468 * 3]));
});

test("missing parts are NaN, never zero", () => {
  const a = frameArray({ leftHand: hand(0.5, 0.5) });
  for (let p = 0; p < 468; p++) assert.ok(Number.isNaN(a[p * 3]) && Number.isNaN(a[p * 3 + 2]), "face " + p);
  for (let p = 489; p < 543; p++) assert.ok(Number.isNaN(a[p * 3 + 1]), "point " + p);
  assert.ok(!Number.isNaN(a[468 * 3]));
  const empty = frameArray({});
  assert.ok(empty.every(Number.isNaN));
  // A face with too few points, or a broken point, is treated as missing too.
  const short = frameArray({ face: face(100) });
  assert.ok(Number.isNaN(short[0]));
  const broken = hand(0.5, 0.5); broken[3] = { x: undefined, y: 0.2 };
  const b = frameArray({ rightHand: broken });
  assert.ok(Number.isNaN(b[(522 + 3) * 3]));
  assert.ok(!Number.isNaN(b[522 * 3]));
});

// ---------- left and right ----------
test("labels: MediaPipe's Left and Right are the signer's own hands on an un-mirrored frame", () => {
  assert.equal(sideFromLabel("Left"), "left");
  assert.equal(sideFromLabel("Right"), "right");
  assert.equal(sideFromLabel(null), null);
  assert.equal(sideFromLabel("left"), "left");
});

test("with a body, each hand goes to the side of the body wrist it is nearest to, whatever its label", () => {
  // Un-mirrored camera frame: the signer's left wrist is on the right of the picture (bigger x).
  const body = pose(0.7, 0.6, 0.3, 0.6);
  const onTheirLeft = hand(0.71, 0.61), onTheirRight = hand(0.29, 0.6);
  const out = assignHandSides([{ points: onTheirLeft, label: "Right" }, { points: onTheirRight, label: "Right" }], body);
  assert.equal(out.left, onTheirLeft);
  assert.equal(out.right, onTheirRight);
  assert.equal(out.method, "body");
});

test("with a body and one hand, the hand goes to the nearer body wrist", () => {
  const body = pose(0.7, 0.6, 0.3, 0.6);
  const h = hand(0.32, 0.58);
  const out = assignHandSides([{ points: h, label: "Left" }], body);
  assert.equal(out.right, h);
  assert.equal(out.left, null);
});

test("two hands near the same body wrist: the pairing with the smaller total distance wins", () => {
  const body = pose(0.7, 0.6, 0.3, 0.6);
  const a = hand(0.6, 0.6), b = hand(0.68, 0.6);   // both on the picture's right, b nearer the left wrist
  const out = assignHandSides([{ points: a, label: null }, { points: b, label: null }], body);
  assert.equal(out.left, b);
  assert.equal(out.right, a);
});

test("without a body, the labels decide; two hands with the same label keep only the first", () => {
  const a = hand(0.6, 0.6), b = hand(0.3, 0.6);
  const out = assignHandSides([{ points: a, label: "Left" }, { points: b, label: "Right" }], null);
  assert.equal(out.left, a); assert.equal(out.right, b); assert.equal(out.method, "label");
  const same = assignHandSides([{ points: a, label: "Right" }, { points: b, label: "Right" }], null);
  assert.equal(same.right, a); assert.equal(same.left, null);
  const none = assignHandSides([], null);
  assert.equal(none.left, null); assert.equal(none.right, null);
});

test("body and labels agree on both a plain and a mirrored picture", () => {
  // Same signer, picture flipped left to right (x becomes 1 - x). Both trackers judge sides by
  // how the person looks in the picture, so in the mirrored picture both call this hand "right"
  // and its x is flipped too. That is exactly the left-right flip the winner trained with
  // (flip_lr: swap the hands and flip x), so either picture is a sign the reader knows.
  // What must never happen is a mix: plain x with mirrored sides. Matching by body wrist prevents it.
  const flip = (p) => pt(1 - p.x, p.y, p.z);
  const body = pose(0.7, 0.6, 0.3, 0.6), h = hand(0.71, 0.61);
  const mirroredBody = body.map((p, i) => flip(i === 15 ? body[16] : i === 16 ? body[15] : p));
  const plainByBody = assignHandSides([{ points: h, label: null }], body);
  const plainByLabel = assignHandSides([{ points: h, label: "Left" }], null);
  const mirrorByBody = assignHandSides([{ points: h.map(flip), label: null }], mirroredBody);
  const mirrorByLabel = assignHandSides([{ points: h.map(flip), label: "Right" }], null);
  assert.ok(plainByBody.left && plainByLabel.left);
  assert.ok(mirrorByBody.right && mirrorByLabel.right);
});

test("wristsOf lists the wrists left first, then right", () => {
  assert.deepEqual(wristsOf({ left: hand(0.7, 0.6), right: hand(0.3, 0.5) }), [pt(0.7, 0.6, 0), pt(0.3, 0.5, 0)]);
  assert.deepEqual(wristsOf({ left: null, right: hand(0.3, 0.5) }), [pt(0.3, 0.5, 0)]);
  assert.deepEqual(wristsOf({ left: null, right: null }), []);
});

// ---------- stacking ----------
test("stackFrames joins frames into one [T, 543, 3] block, keeping the first 384", () => {
  const f = (v) => new Float32Array(543 * 3).fill(v);
  const s = stackFrames([f(1), f(2), f(3)]);
  assert.deepEqual(s.shape, [3, 543, 3]);
  assert.equal(s.data.length, 3 * 1629);
  assert.equal(s.data[0], 1); assert.equal(s.data[1629], 2); assert.equal(s.data[3 * 1629 - 1], 3);
  const long = stackFrames(Array.from({ length: 400 }, (_, i) => f(i)));
  assert.deepEqual(long.shape, [384, 543, 3]);
  assert.equal(long.data[383 * 1629], 383);
  assert.throws(() => stackFrames([]), /no frames/i);
});

// ---------- scores ----------
test("toProbabilities: raw scores go through softmax and add up to 1", () => {
  const p = toProbabilities([2, 1, 0, -1]);
  const sum = p.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6);
  assert.ok(p[0] > p[1] && p[1] > p[2] && p[2] > p[3]);
  assert.ok(Math.abs(p[0] - Math.exp(2) / (Math.exp(2) + Math.exp(1) + 1 + Math.exp(-1))) < 1e-6);
  // Big scores do not overflow.
  const big = toProbabilities([1000, 999]);
  assert.ok(Math.abs(big[0] - 1 / (1 + Math.exp(-1))) < 1e-6);
});

test("toProbabilities leaves scores alone when they already are a distribution", () => {
  assert.deepEqual(toProbabilities([0.7, 0.2, 0.1]), [0.7, 0.2, 0.1]);
});

test("topSigns returns the best 3, best first", () => {
  const labels = ["a", "b", "c", "d", "e"];
  const top = topSigns([0.1, 0.4, 0.05, 0.3, 0.15], labels, 3);
  assert.deepEqual(top.map((t) => t.label), ["b", "d", "e"]);
  assert.deepEqual(top.map((t) => t.index), [1, 3, 4]);
  assert.equal(top[0].p, 0.4);
});

test("pickSuggestions: nothing when no word, and no close pair, is sure enough", () => {
  const labels = ["hello", "thankyou", "please", "yes", "no"];
  assert.deepEqual(pickSuggestions([0.2, 0.2, 0.2, 0.2, 0.2], labels, { threshold: 0.5 }), []);
  assert.deepEqual(pickSuggestions([0.24, 0.19, 0.19, 0.19, 0.19], labels, { threshold: 0.5 }), []);   // top two only 0.43 together
  assert.ok(SUGGEST_THRESHOLD > 0 && SUGGEST_THRESHOLD < 1);
});

// Close call (added Dec 11, rule written in eval/DEVIATIONS.md before it was measured): the reader is
// split between two words, so neither reaches the line alone, but together they do.
test("pickSuggestions: a close call between two words shows just those two, marked as close", () => {
  const labels = ["why", "sick", "please", "yes"];
  const s = pickSuggestions([0.45, 0.4, 0.1, 0.05], labels, { threshold: 0.5, floor: 0.05 });
  assert.deepEqual(s.map((x) => x.word), ["why", "sick"]);
  assert.ok(s.every((x) => x.close === true));
  assert.equal(s.closeCall, true);
});

test("pickSuggestions: not a close call when the second word is under half the first", () => {
  const labels = ["why", "sick", "please", "yes"];
  assert.deepEqual(pickSuggestions([0.45, 0.2, 0.2, 0.15], labels, { threshold: 0.5 }), []);
  // exactly half still counts
  assert.equal(pickSuggestions([0.4, 0.2, 0.2, 0.2], labels, { threshold: 0.5 }).length, 2);
});

test("pickSuggestions: broken scores (NaN) never make a close call", () => {
  const labels = ["why", "sick", "please", "yes"];
  assert.deepEqual(pickSuggestions([NaN, 0.4, 0.1, 0.05], labels, { threshold: 0.5 }), []);
  assert.deepEqual(pickSuggestions([0.45, NaN, 0.1, 0.05], labels, { threshold: 0.5 }), []);
  assert.deepEqual(pickSuggestions([NaN, NaN, NaN, NaN], labels, { threshold: 0.5 }), []);
});

test("pickSuggestions: a sure guess is shown as before, not as a close call", () => {
  const labels = ["why", "sick", "please", "yes"];
  const s = pickSuggestions([0.55, 0.4, 0.03, 0.02], labels, { threshold: 0.5, floor: 0.05 });
  assert.deepEqual(s.map((x) => x.word), ["why", "sick"]);
  assert.ok(!s.closeCall && s.every((x) => !x.close));
});

test("pickSuggestions: up to 3 words above the threshold, tiny alternatives dropped, words readable", () => {
  const labels = ["hello", "thankyou", "please", "yes"];
  const s = pickSuggestions([0.8, 0.12, 0.07, 0.01], labels, { threshold: 0.5, floor: 0.05 });
  assert.deepEqual(s.map((x) => x.word), ["hello", "thank you", "please"]);
  const s2 = pickSuggestions([0.9, 0.08, 0.01, 0.01], labels, { threshold: 0.5, floor: 0.05 });
  assert.deepEqual(s2.map((x) => x.word), ["hello", "thank you"]);
  // raw scores are turned into probabilities first
  const s3 = pickSuggestions([10, 0, 0, 0], labels, { threshold: 0.5 });
  assert.equal(s3[0].word, "hello");
  assert.ok(s3[0].p > 0.99);
});

test("displayWord turns the joined labels into plain words", () => {
  assert.equal(displayWord("thankyou"), "thank you");
  assert.equal(displayWord("callonphone"), "call on phone");
  assert.equal(displayWord("hesheit"), "he/she/it");
  assert.equal(displayWord("TV"), "TV");
  assert.equal(displayWord("hello"), "hello");
});

// ---------- label map ----------
test("labelsFromMap orders labels by index and rejects gaps or repeats", () => {
  assert.deepEqual(labelsFromMap({ b: 1, a: 0, c: 2 }), ["a", "b", "c"]);
  assert.throws(() => labelsFromMap({ a: 0, b: 2 }), /index/i);
  assert.throws(() => labelsFromMap({ a: 0, b: 0 }), /index/i);
  assert.throws(() => labelsFromMap(null), /list/i);
});

// The model files are not in every copy (a public copy leaves them out until the license is confirmed).
// These three checks need them, so they are skipped there, with the reason shown, instead of failing.
// They skip only when the copy does not have the file at all (git does not list it, or no git):
// a file git lists but that is missing still fails, so a lost model can't hide behind a skip.
const { existsSync } = await import("node:fs");
const { execFileSync } = await import("node:child_process");
const gitLists = (f) => { try { return execFileSync("git", ["ls-files", "--", f], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() !== ""; } catch (e) { return false; } };
const notInCopy = (f) => !existsSync(path.join(ROOT, f)) && !gitLists(f) && "model files not included in this copy";
const NO_MODEL = notInCopy("models/whole-signs/model.tflite");
const NO_MAP = notInCopy("models/whole-signs/sign_to_prediction_index_map.json");

test("the real label map has 250 signs, indexes 0 to 249", { skip: NO_MAP }, async () => {
  const map = JSON.parse(await readFile(path.join(ROOT, "models/whole-signs/sign_to_prediction_index_map.json"), "utf8"));
  const labels = labelsFromMap(map);
  assert.equal(labels.length, 250);
  for (const w of ["hello", "thankyou", "please", "yes", "no", "water", "where", "wait"]) assert.ok(labels.includes(w), w);
});

// ---------- the model file's input shape ----------
test("findInputShape reads the real file: input 'serving_default_inputs:0', any number of frames x 543 x 3", { skip: NO_MODEL }, async () => {
  const bytes = new Uint8Array(await readFile(path.join(ROOT, "models/whole-signs/model.tflite")));
  const info = findInputShape(bytes);
  assert.equal(info.name, "serving_default_inputs:0");
  assert.deepEqual(info.signature, [-1, 543, 3]);
  assert.deepEqual(info.shape, [1, 543, 3]);
});

test("withFrameCount writes the frame count into a copy and leaves the original bytes alone", { skip: NO_MODEL }, async () => {
  const bytes = new Uint8Array(await readFile(path.join(ROOT, "models/whole-signs/model.tflite")));
  const copy = withFrameCount(bytes, 42);
  assert.notEqual(copy, bytes);
  assert.equal(copy.length, bytes.length);
  assert.deepEqual(findInputShape(copy).signature, [42, 543, 3]);
  assert.deepEqual(findInputShape(copy).shape, [42, 543, 3]);
  assert.deepEqual(findInputShape(bytes).signature, [-1, 543, 3]);
  let changed = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== copy[i]) changed++;
  assert.ok(changed > 0 && changed <= 8, "only the two frame-count numbers change, got " + changed + " bytes");
  assert.throws(() => withFrameCount(bytes, 0), /frame/i);
});

// ---------- windowing: when a sign starts and ends ----------
const blank = () => new Float32Array(1629);
function feed(seg, steps) {
  const out = [];
  for (const s of steps) { const w = seg.push({ t: s.t, wrists: s.wrists, data: blank() }); if (w) out.push(w); }
  return out;
}
const moving = (t0, t1, dt = 33, from = 0.2, speed = 1) => {   // speed: picture widths per second
  const list = [];
  for (let t = t0; t <= t1; t += dt) list.push({ t, wrists: [{ x: from + speed * (t - t0) / 1000, y: 0.5 }] });
  return list;
};
const still = (t0, t1, x = 0.5, dt = 33) => {
  const list = [];
  for (let t = t0; t <= t1; t += dt) list.push({ t, wrists: [{ x, y: 0.5 }] });
  return list;
};
const gone = (t0, t1, dt = 33) => {
  const list = [];
  for (let t = t0; t <= t1; t += dt) list.push({ t, wrists: [] });
  return list;
};

test("a sign starts when a hand comes into view and ends when the hands are gone for 0.4 s", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, [...gone(0, 300), ...moving(333, 1300, 33, 0.2, 0.3), ...gone(1333, 2000)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].reason, "hands-down");
  assert.equal(out[0].start, 333);
  // trailing frames without a hand are trimmed
  assert.equal(out[0].frames.length, moving(333, 1300, 33, 0.2, 0.3).length);
});

test("a short blink of no hand (under 0.4 s) does not end the sign", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, [...moving(0, 600, 33, 0.2, 0.3), ...gone(633, 900), ...moving(933, 1500, 33, 0.4, 0.3), ...gone(1533, 2100)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].start, 0);
});

test("a sign also ends when the hands move and then hold still for 0.6 s", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, [...moving(0, 700, 33, 0.1, 1), ...still(733, 1500, 0.8)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].reason, "pause");
});

test("after a pause the held hand does not start a new sign until it moves again", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, [...moving(0, 700, 33, 0.1, 1), ...still(733, 3000, 0.8)]);
  assert.equal(out.length, 1);
  const more = feed(seg, [...moving(3033, 3700, 33, 0.8, -1), ...gone(3733, 4300)]);
  assert.equal(more.length, 1);
  assert.equal(more[0].reason, "hands-down");
});

test("a hand that just stays still (like a held letter) never makes a whole-sign window by pausing", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, still(0, 3000));
  assert.equal(out.length, 0);
});

test("a long window is cut at 4 s", () => {
  const seg = createSignSegmenter();
  const steps = [];
  for (let t = 0; t <= 5000; t += 33) steps.push({ t, wrists: [{ x: 0.5 + 0.3 * Math.sin(t / 100), y: 0.5 }] });
  const out = feed(seg, steps);
  assert.ok(out.length >= 1);
  assert.equal(out[0].reason, "too-long");
  assert.ok(out[0].end - out[0].start <= 4000);
});

test("too short (a hand flashes past) gives nothing", () => {
  const seg = createSignSegmenter();
  const out = feed(seg, [...moving(0, 150), ...gone(183, 800)]);
  assert.equal(out.length, 0);
});

test("reset drops a sign in progress", () => {
  const seg = createSignSegmenter();
  feed(seg, moving(0, 600, 33, 0.2, 0.3));
  seg.reset();
  const out = feed(seg, gone(633, 1300));
  assert.equal(out.length, 0);
});

// A copy of Countersign without the model file (for example a public copy while the model's license
// is unconfirmed) says so plainly instead of "could not load". Done in index.html only: the reader
// module is frozen for the whole-sign test.
test("the switch says 'not included' when the model file is missing (404)", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(page, /const WHOLE_MISSING = "Whole-sign suggestions are not included in this copy of Countersign\. Everything else still works\.";/);
  assert.match(page, /const missing = await fetch\(wholeSigns\.lib \? wholeSigns\.lib\.MODEL_URL : "models\/whole-signs\/model\.tflite", \{ method: "HEAD" \}\)\s*\.then\(\(r\) => r\.status === 404, \(\) => false\);/);
  assert.match(page, /wholeStatus\.textContent = missing \? WHOLE_MISSING : WHOLE_FAILED;/);
});
