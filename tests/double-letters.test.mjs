// Double letters (the LL in HELLO). In ASL fingerspelling the second letter is shown by a small,
// quick hop or slide of the same hand shape. Every hand position here is MADE UP: nothing in this
// file says how real signers move. A real signer has to check it (TRY-IT.md row 2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPipeline } from "../src/signs/pipeline.js";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { createDoubleLetterDetector } from "../src/signs/double-letter.js";
import { createSentenceBuilder } from "../src/signs/sentence.js";
import { SHAPES, handAt, seeded } from "./helpers/fake-hand.mjs";

const DT = 33, SIZE = 0.15;   // 30 frames a second; the palm is SIZE wide in the image

// A reader that says whatever the frame says, so the test controls every guess.
const sayReader = () => ({
  name: "test", async ready() {}, reset() {},
  read: (frame) => frame.say ? { label: frame.say, kind: /^[A-Z]$/.test(frame.say) ? "letter" : "shape", confidence: null, source: "test" }
    : { label: null, kind: null, confidence: null, source: "test" }
});

// Frames of one hand shape at a spot, with a little tracker shake (in palms).
function still(say, frames, at, { shape = SHAPES.L, jitter = 0.03, seed = 1 } = {}) {
  const r = seeded(seed);
  return Array.from({ length: frames }, () => ({
    hand: handAt(shape(), { x: at.x + (r() - 0.5) * 2 * jitter * SIZE, y: at.y + (r() - 0.5) * 2 * jitter * SIZE }, SIZE), say }));
}
// Frames moving in a straight line from `from` to `to` (image units), `say` on each.
function move(say, frames, from, to, { shape = SHAPES.L } = {}) {
  return Array.from({ length: frames }, (_, i) => {
    const k = (i + 1) / frames;
    return { hand: handAt(shape(), { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, SIZE), say };
  });
}
const palms = (p, dx, dy = 0) => ({ x: p.x + dx * SIZE, y: p.y + dy * SIZE });

function play(frames, { pipeline = createPipeline({ recognizer: sayReader() }), sentence = null } = {}) {
  let t = 0;
  const emitted = [];
  for (const f of frames) {
    const out = pipeline.handle({ hand: f.hand, worldHand: null, handedness: f.hand ? "Right" : null, face: null, pose: null, aspect: 1, t, say: f.say });
    if (out.emitted) { emitted.push(out.emitted); sentence?.sign(out.emitted); }
    t += DT;
  }
  return { text: pipeline.text(), emitted };
}

const A = { x: 0.5, y: 0.45 };

test("a quick small hop with the same letter makes a double letter: LL", () => {
  const frames = [...still("L", 20, A), ...move("L", 6, A, palms(A, 0.5)), ...still("L", 20, palms(A, 0.5), { seed: 2 })];
  assert.equal(play(frames).text, "LL");
});

test("the hop also works when the reader names nothing while the hand moves (blur)", () => {
  const frames = [...still("L", 20, A), ...move(null, 6, A, palms(A, 0.6)), ...still("L", 20, palms(A, 0.6), { seed: 2 })];
  assert.equal(play(frames).text, "LL");
});

test("a short downward slide counts too", () => {
  const frames = [...still("S", 20, A, { shape: SHAPES.A }), ...move("S", 5, A, palms(A, 0, 0.45), { shape: SHAPES.A }),
    ...still("S", 20, palms(A, 0, 0.45), { shape: SHAPES.A, seed: 3 })];
  assert.equal(play(frames).text, "SS");
});

test("HELLO: the double L joins the spelled word, and sentence mode gets it once", () => {
  const B = palms(A, 0.5);
  const frames = [...still("H", 14, A), ...still("E", 14, A), ...still("L", 16, A),
    ...move("L", 6, A, B), ...still("L", 16, B, { seed: 4 }), ...still("O", 14, B, { seed: 5 })];
  let clock = 0;
  const sentence = createSentenceBuilder({ now: () => clock });
  const pipeline = createPipeline({ recognizer: sayReader() });
  let t = 0;
  for (const f of frames) {
    clock = t;
    const out = pipeline.handle({ hand: f.hand, handedness: "Right", aspect: 1, t, say: f.say });
    if (out.emitted) sentence.sign(out.emitted);
    t += DT;
  }
  assert.equal(pipeline.text(), "HELLO");
  assert.deepEqual(sentence.words, ["HELLO"]);
});

test("holding one letter still for 4 seconds stays one letter", () => {
  assert.equal(play(still("L", 120, A, { jitter: 0.05 })).text, "L");
});

test("slow drift while holding a letter is not a double letter", () => {
  // 1.5 palms over 2 seconds, then still: a signer's hand wandering, not a hop.
  const frames = [...still("L", 20, A), ...move("L", 60, A, palms(A, 1.5)), ...still("L", 20, palms(A, 1.5), { seed: 2 })];
  assert.equal(play(frames).text, "L");
});

test("a big arm move with the same shape is not a double letter", () => {
  const frames = [...still("L", 20, A), ...move("L", 8, A, palms(A, 3.5)), ...still("L", 20, palms(A, 3.5), { seed: 2 })];
  assert.equal(play(frames).text, "L");
});

test("a hop that lands on a different letter gives only that letter: LA, not LLA", () => {
  const frames = [...still("L", 20, A), ...move(null, 6, A, palms(A, 0.5)), ...still("A", 20, palms(A, 0.5), { shape: SHAPES.A, seed: 2 })];
  assert.equal(play(frames).text, "LA");
});

test("a long blur after the hop lets the caption builder count the letter itself, never three times", () => {
  // 12 frames with nothing read: the caption builder lets go of the held L on its own and
  // counts the next L. The hop must not add a third.
  const frames = [...still("L", 20, A), ...move(null, 6, A, palms(A, 0.5)), ...still(null, 12, palms(A, 0.5), { seed: 2 }),
    ...still("L", 20, palms(A, 0.5), { seed: 3 })];
  assert.equal(play(frames).text, "LL");
});

test("whole shapes and taught signs never double", () => {
  const frames = [...still("I love you", 20, A, { shape: SHAPES["I love you"] }), ...move("I love you", 6, A, palms(A, 0.5), { shape: SHAPES["I love you"] }),
    ...still("I love you", 20, palms(A, 0.5), { shape: SHAPES["I love you"], seed: 2 })];
  assert.equal(play(frames).text, "I love you");
});

test("a lost hand in the middle of the hop cancels it", () => {
  const gone = Array.from({ length: 15 }, () => ({ hand: null, say: null }));
  const frames = [...still("L", 20, A), ...move("L", 3, A, palms(A, 0.25)), ...gone, ...still("L", 20, palms(A, 0.5), { seed: 2 })];
  // The hand was gone for 0.5 s: the caption builder counts the L again on its own (old rule),
  // and the hop adds nothing on top.
  assert.equal(play(frames).text, "LL");
});

// ---------- the two small parts on their own ----------
test("caption builder: repeatLetter adds the held letter once, only if nothing newer was added", () => {
  const b = createCaptionBuilder();
  let t = 0;
  for (let i = 0; i < 12; i++, t += DT) b.push({ label: "L", kind: "letter" }, t);
  const hopStart = t;
  assert.deepEqual(b.repeatLetter("L", t + 300, hopStart), { label: "L", joinLetter: true, double: true });
  assert.equal(b.text(), "LL");
  assert.equal(b.repeatLetter("L", t + 400, hopStart), null);    // already added after the hop began
  assert.equal(b.repeatLetter("A", t + 500, t + 450), null);     // not the letter that is held
  for (let i = 0; i < 12; i++, t += DT) b.push({ label: "L", kind: "letter" }, t + 600);
  assert.equal(b.text(), "LL");                                   // still holding: no third L
});

test("detector: bad input never throws and never fires", () => {
  const d = createDoubleLetterDetector();
  assert.equal(d.update({ t: 0, label: "L", held: "L", hand: null }), null);
  assert.equal(d.update({ t: 33, label: "L", held: "L", hand: [] }), null);
  assert.equal(d.update({ t: 66, label: "L", held: "L", hand: [{ x: NaN, y: 0 }] }), null);
  // A full 21-point hand whose center point is NaN: the length check passes, the NaN check must catch it.
  const bad = handAt(SHAPES.L(), A, SIZE).map((p, i) => i === 9 ? { ...p, x: NaN } : p);
  assert.equal(bad.length, 21);
  for (let t = 100; t < 1500; t += DT) assert.equal(d.update({ t, label: "L", held: "L", hand: bad }), null);
  assert.equal(d.update({}), null);
});

test("never a third copy in a row: two hops give LL, not LLL", () => {
  const B = palms(A, 0.5), C = palms(A, 1.0);
  const frames = [...still("L", 20, A), ...move("L", 6, A, B), ...still("L", 20, B, { seed: 2 }),
    ...move("L", 6, B, C), ...still("L", 20, C, { seed: 3 })];
  assert.equal(play(frames).text, "LL");
});

test("a hop, then a short gap with nothing read, then the same letter: still LL, never LLL", () => {
  // Found in code review (Dec 11): after 10 empty frames the caption builder lets go of the held L,
  // so the next L used to be counted on its own and joined: LLL.
  const B = palms(A, 0.5);
  const frames = [...still("L", 20, A), ...move("L", 6, A, B), ...still("L", 20, B, { seed: 2 }),
    ...still(null, 12, B, { seed: 3 }), ...still("L", 20, B, { seed: 4 })];
  assert.equal(play(frames).text, "LL");
});

test("one-finger letters double too: a hop with I gives II", () => {
  // Found in code review (Dec 11): the hop moves the fingertip, which looked like the start of a J,
  // and the hit was thrown away.
  const B = palms(A, 0.5);
  const frames = [...still("I", 20, A, { shape: SHAPES.I }), ...move("I", 6, A, B, { shape: SHAPES.I }),
    ...still("I", 20, B, { shape: SHAPES.I, seed: 2 })];
  assert.equal(play(frames).text, "II");
});
