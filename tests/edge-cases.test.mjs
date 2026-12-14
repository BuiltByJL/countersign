// Edge cases for sentence mode and the moving letters J and Z.
// Every hand position here is MADE UP (tests/helpers/fake-hand.mjs and motion-harness.mjs).
// Nothing in this file says anything about how real signers move.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSentenceBuilder, tidySentence } from "../src/signs/sentence.js";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { createPipeline } from "../src/signs/pipeline.js";
import { createRecognizer } from "../src/signs/recognizer.js";
import { featuresWorld } from "../src/signs/hand-shape.js";
import { SHAPES, POINTING, mirror, rotate, seeded, handAt, thumbSideX, jPath, zPath, polyline } from "./helpers/fake-hand.mjs";
import { falseRate, trueRate } from "./helpers/motion-harness.mjs";

const PINKY = 20, INDEX = 8;
const done = (events) => events.filter((e) => e.type === "done");

// ---------- frame builders (same as tests/motion-letters.test.mjs) ----------
function holdStill(makeHand, frames, { tipIndex = PINKY, at = { x: 0.5, y: 0.4 }, size = 0.15, jitter = 0.03, seed = 1, say } = {}) {
  const random = seeded(seed);
  return Array.from({ length: frames }, () => {
    const tip = { x: at.x + (random() - 0.5) * 2 * jitter * size, y: at.y + (random() - 0.5) * 2 * jitter * size };
    return { hand: handAt(makeHand(), tip, size, tipIndex), say };
  });
}
function trace(makeHand, path, { tipIndex = PINKY, at = { x: 0.5, y: 0.4 }, size = 0.15, say } = {}) {
  return path.map((p) => ({ hand: handAt(makeHand(), { x: at.x + p.x * size, y: at.y + p.y * size }, size, tipIndex), say }));
}
function resample(path, frames) {
  return Array.from({ length: frames }, (_, i) => {
    const u = (i / (frames - 1)) * (path.length - 1), a = Math.floor(u), b = Math.min(path.length - 1, a + 1), k = u - a;
    return { x: path[a].x + (path[b].x - path[a].x) * k, y: path[a].y + (path[b].y - path[a].y) * k };
  });
}
const gone = (frames) => Array.from({ length: frames }, () => ({ hand: null }));
function signJ(makeHand = SHAPES.I, { frames = 24, size = 0.15, at = { x: 0.5, y: 0.35 }, holdFrames = 4, side, say } = {}) {
  const s = side ?? thumbSideX(makeHand());
  return [...holdStill(makeHand, holdFrames, { at, size, say }), ...trace(makeHand, resample(jPath(s, 24), frames), { at, size, say })];
}
function signZ(makeHand = POINTING, { frames = 30, size = 0.15, at = { x: 0.45, y: 0.3 }, holdFrames = 4, dir = 1, say } = {}) {
  return [...holdStill(makeHand, holdFrames, { tipIndex: INDEX, at, size, say }),
    ...trace(makeHand, resample(zPath(dir, 30), frames), { tipIndex: INDEX, at, size, say })];
}
// Knocks out frames (no hand) at the given positions of a frame list.
const drop = (frames, at) => frames.map((f, i) => at.includes(i) ? { hand: null } : f);

const sayReader = () => ({
  name: "test", async ready() {}, reset() {},
  read: (frame) => frame.say ? { label: frame.say, kind: /^[A-Z]$/.test(frame.say) ? "letter" : "shape", confidence: null, source: "test" }
    : { label: null, kind: null, confidence: null, source: "test" }
});

// ---------- a stand-in for the page ----------
// Copies what index.html does with each tracked frame (read only, not changed by this work):
//   line 1230: pipeline.resetMotion() when the hand is missing or its side changed
//   line 1307: pipeline.handle(...)
//   line 1317: sentence.sign(emitted) or sentence.frame({ hand, forming: guess && guess !== live })
// The sentence clock is the frame time, like performance.now() on the page.
function page({ pipeline, sentence = null, dt = 33, side = "Right" }) {
  let activeHand = null, t = 0;
  const events = [], emitted = [];
  return {
    events, emitted,
    clock: () => t,
    play(frames) {
      for (const f of frames) {
        const seen = f.hand ? (f.side ?? side) : null;
        if (!f.hand || seen !== activeHand) pipeline.resetMotion();
        activeHand = seen;
        const out = pipeline.handle({ hand: f.hand, worldHand: null, handedness: seen, face: null, pose: null, aspect: 1, t, say: f.say });
        if (out.emitted) emitted.push(out.emitted);
        if (sentence) {
          const g = out.guess && out.guess.label;
          events.push(...(out.emitted ? sentence.sign(out.emitted) : sentence.frame({ hand: !!f.hand, forming: !!g && g !== out.live })));
        }
        t += dt;
      }
      return this;
    }
  };
}
function pageWithSentence(recognizer = createRecognizer("rules"), opts = {}) {
  const pipeline = createPipeline({ recognizer, ...opts });
  let p = null;
  const sentence = createSentenceBuilder({ now: () => p.clock() });
  p = page({ pipeline, sentence });
  return Object.assign(p, { pipeline, sentence });
}

// ---------- caption builder + sentence, driven frame by frame ----------
// steps: [label or null, ms]; a label is shown (as a still letter) for that long, null = the
// hand is in view but the reader names nothing (moving between letters).
function spell(steps, { pauseMs, dt = 33 } = {}) {
  let t = 1000;
  const b = createCaptionBuilder();
  const s = createSentenceBuilder({ now: () => t, ...(pauseMs ? { pauseMs } : {}) });
  const events = [];
  for (const [label, ms] of steps) {
    for (const end = t + ms; t < end; t += dt) {
      const out = b.push(label ? { label, kind: "letter" } : null, t);
      events.push(...(out.emitted ? s.sign(out.emitted) : s.frame({ hand: true, forming: !!label && label !== out.live })));
    }
  }
  for (let i = 0; i < 200; i++) { t += dt; events.push(...s.frame({ hand: false })); }
  return done(events).map((d) => d.words);
}

// =====================================================================
// Sentence mode
// =====================================================================

test("two spelled words: the 2.0 s pause leaves only a narrow window between the 1.5 s join gap and the end of the sentence", () => {
  // C-A-T, a gap with the hand in view but no letter read, then D-O-G. Each letter is shown
  // for 400 ms (it counts after 10 frames, about 300 ms). Result for each gap:
  //   "joined"   CATDOG as one word (gap shorter than the 1.5 s join gap)
  //   "one"      CAT DOG, one sentence (what a signer wants)
  //   "two"      CAT. / DOG. as two sentences
  const outcome = (gap, hold = 400, pauseMs) => {
    const s = spell([["C", 400], [null, 150], ["A", 400], [null, 150], ["T", hold], [null, gap], ["D", 400], [null, 150], ["O", 400], [null, 150], ["G", 400]], { pauseMs });
    if (s.length === 2) return "two";
    return s[0].length === 1 ? "joined" : "one";
  };
  const sweep = (hold, pauseMs) => {
    const one = [];
    for (let gap = 1200; gap <= 3600; gap += 33) if (outcome(gap, hold, pauseMs) === "one") one.push(gap);
    return one.length ? [one[0], one[one.length - 1]] : null;
  };
  // Today (2.0 s pause): only gaps of about 1.45 to 1.85 s give one sentence of two words.
  // The gap is counted from the end of the last letter's hold, the pause from the moment the
  // letter was read, so every 100 ms the last letter is held beyond that moment eats the window.
  const today = sweep(400);
  assert.ok(today, "some window exists with a short hold");
  assert.ok(today[1] - today[0] <= 500, "window today: " + today);
  const held = sweep(800);
  assert.ok(held === null || held[1] - held[0] <= 66, "holding the last letter 0.8 s: no usable window: " + held);
  // With a 3.0 s pause the window is about a second wider, and survives a longer hold.
  const longer = sweep(400, 3000);
  assert.ok(longer[1] - longer[0] >= today[1] - today[0] + 900, "window with 3 s: " + longer);
  assert.ok(sweep(800, 3000), "3 s pause: a 0.8 s hold still leaves a window");
  // Numbers printed for the report (made-up timing, not a real signer).
  console.log("two spelled words, one-sentence gap window (ms):", JSON.stringify({
    pause2000_hold400: today, pause2000_hold800: sweep(800), pause2500_hold400: sweep(400, 2500),
    pause3000_hold400: longer, pause3000_hold800: sweep(800, 3000) }));
});

test("pauseMs, graceMs and maxMs are real options, can be changed later, and bad values fall back to the defaults", () => {
  let t = 0;
  const s = createSentenceBuilder({ pauseMs: 3000, now: () => t });
  s.sign({ label: "hello" });
  t = 2900; assert.deepEqual(s.tick(), []);
  t = 3000; assert.equal(s.tick()[0].reason, "pause");
  s.configure({ pauseMs: 2500 });
  assert.equal(s.options.pauseMs, 2500);
  s.sign({ label: "yes" });
  t = 5400; assert.deepEqual(s.tick(), []);
  t = 5500; assert.equal(s.tick()[0].reason, "pause");
  // NaN or a negative number would make the pause never end, or end at once.
  const bad = createSentenceBuilder({ pauseMs: NaN, graceMs: -1, maxMs: "x", now: () => t });
  assert.deepEqual(bad.options, { pauseMs: 2000, graceMs: 1500, maxMs: 30000 });
  bad.configure({ pauseMs: Infinity });
  assert.equal(bad.options.pauseMs, 2000);
});

test("hello, J-O-E, thank you: whole word, spelled name, whole word in one sentence", () => {
  let t = 1000;
  const b = createCaptionBuilder();
  const s = createSentenceBuilder({ now: () => t });
  const ev = [];
  const feed = (e) => { if (e) ev.push(...s.sign(e)); };
  feed(b.motion("hello", t));
  t += 400;
  const holdStart = t;
  for (let i = 0; i < 12; i++, t += 33) feed(b.push({ label: "I", kind: "letter" }, t).emitted);
  feed(b.motionLetter("J", t + 300, { onset: t, holdStart })); t += 300;
  for (const L of ["O", "E"]) {
    for (let i = 0; i < 4; i++, t += 33) feed(b.push(null, t).emitted);
    for (let i = 0; i < 12; i++, t += 33) feed(b.push({ label: L, kind: "letter" }, t).emitted);
  }
  t += 500;
  feed(b.motion("thank you", t));
  assert.deepEqual(s.words, ["hello", "JOE", "thank you"]);
  t += 2000;
  const d = done(s.tick());
  assert.equal(d.length, 1);
  assert.equal(d[0].text, "Hello JOE thank you.");
});

test("the hand flickering out of view for 1 to 3 frames mid-word or between words changes nothing", () => {
  for (const lost of [1, 2, 3]) {
    // Inside a letter (the A) and between letters.
    const pipeline = createPipeline({ recognizer: sayReader() });
    let p;
    const sentence = createSentenceBuilder({ now: () => p.clock() });
    p = page({ pipeline, sentence });
    const letter = (L, n = 14) => holdStill(SHAPES.B, n, { say: L });
    p.play(letter("C")).play(drop(letter("A", 18), [5, 6, 7].slice(0, lost))).play(gone(lost)).play(letter("T"));
    p.play(gone(lost)).play(letter("S"));
    assert.deepEqual(sentence.words, ["CATS"], lost + " frames lost");
    for (let i = 0; i < 80; i++) p.play(gone(1));
    assert.deepEqual(done(p.events).map((d) => d.text), ["CATS."]);
  }
});

test("a dropped frame or a one-frame reader flicker during the grace does not cut the word off", () => {
  for (const flicker of [{ hand: false }, { hand: true, forming: false }]) {
    let t = 0;
    const s = createSentenceBuilder({ pauseMs: 2000, graceMs: 1500, now: () => t });
    s.sign({ label: "C", joinLetter: false });
    t = 500; s.sign({ label: "A", joinLetter: true });
    // From 1.9 s after the A, the next letter is forming. One frame (at about 2.6 s) sees no
    // hand, or no shape.
    const ev = [];
    for (let i = 0; i < 30; i++) { t = 2400 + i * 33; ev.push(...s.frame(i === 7 ? flicker : { hand: true, forming: true })); }
    ev.push(...s.sign({ label: "T", joinLetter: true }));
    assert.equal(done(ev).length, 0, JSON.stringify(flicker));
    assert.deepEqual(s.words, ["CAT"]);
  }
  // But a longer loss (here 0.4 s) still ends it: the grace is only for a letter on its way.
  let t = 0;
  const s = createSentenceBuilder({ now: () => t });
  s.sign({ label: "C" });
  const ev = [];
  for (t = 1900; t < 2200; t += 33) ev.push(...s.frame({ hand: true, forming: true }));
  for (; t < 2600; t += 33) ev.push(...s.frame({ hand: false }));
  assert.equal(done(ev).length, 1);
});

test("buttons: Done twice, Done with nothing, Undo with nothing, Undo until empty then sign again, Clear mid-word", () => {
  let t = 0;
  const s = createSentenceBuilder({ now: () => t });
  assert.deepEqual(s.finish(), [], "Done with nothing");
  assert.deepEqual(s.undo(), [], "Undo with nothing");
  assert.deepEqual(s.clear(), [], "Clear with nothing");

  s.sign({ label: "hello" });
  t = 100;
  assert.equal(done(s.finish()).length, 1);
  t = 150;
  assert.deepEqual(s.finish(), [], "a quick second Done says nothing");

  s.sign({ label: "hello" }); s.sign({ label: "C" }); s.sign({ label: "A", joinLetter: true });
  assert.deepEqual(s.undo().at(-1).words, ["hello"]);
  assert.deepEqual(s.undo().at(-1).words, []);
  assert.deepEqual(s.undo(), []);
  assert.equal(s.active, false);
  t = 400; s.sign({ label: "T", joinLetter: true });          // the caption builder still thinks it joins
  assert.deepEqual(s.words, ["T"]);
  t = 2399; assert.deepEqual(s.tick(), []);
  t = 2400; assert.deepEqual(done(s.tick()).map((d) => d.text), ["T."], "the pause is counted from the new sign");
  t = 9000; assert.deepEqual(s.tick(), []);

  s.sign({ label: "C" }); s.sign({ label: "A", joinLetter: true });
  assert.deepEqual(s.clear(), [{ type: "update", text: "", words: [] }]);
  s.sign({ label: "T", joinLetter: true });
  assert.deepEqual(s.words, ["T"], "a letter after Clear starts a new word");
  t = 20000; assert.deepEqual(done(s.tick()).map((d) => d.text), ["T."], "nothing from before Clear is read");
});

test("the 30 s limit reached mid-word ends the sentence there; the next letter starts a new word", () => {
  // Design, not changed: the limit is a hard stop. The word being spelled is split.
  let t = 0;
  const s = createSentenceBuilder({ now: () => t });
  const ev = [];
  ev.push(...s.sign({ label: "hello" }));
  for (t = 1500; t < 29000; t += 1500) ev.push(...s.sign({ label: "yes" }));
  t = 29500; ev.push(...s.sign({ label: "C" }));
  t = 29900; ev.push(...s.sign({ label: "A", joinLetter: true }));
  t = 30300; ev.push(...s.sign({ label: "T", joinLetter: true }));
  const d = done(ev);
  assert.equal(d.length, 1);
  assert.equal(d[0].reason, "max");
  assert.equal(d[0].words.at(-1), "CA");
  assert.deepEqual(s.words, ["T"]);
  // A letter forming at the limit gets no grace: the limit wins.
  const s2 = createSentenceBuilder({ now: () => t });
  t = 0; s2.sign({ label: "C" });
  for (t = 1000; t < 30000; t += 1000) s2.sign({ label: "A", joinLetter: true });
  t = 30000;
  assert.equal(s2.frame({ hand: true, forming: true })[0].reason, "max");
});

test("a replace event first in a sentence, after Undo, and after the sentence already ended", () => {
  let t = 0;
  const s = createSentenceBuilder({ now: () => t });
  s.sign({ label: "J", joinLetter: true, replaces: "I" });
  assert.deepEqual(s.words, ["J"], "first event: just added");
  s.finish();

  s.sign({ label: "hello" }); s.sign({ label: "I" });
  s.undo();
  s.sign({ label: "J", joinLetter: false, replaces: "I" });
  assert.deepEqual(s.words, ["hello", "J"], "after Undo: hello stays");
  s.clear();

  s.sign({ label: "H" }); s.sign({ label: "I", joinLetter: true });
  t = 2500;
  const ev = s.sign({ label: "J", joinLetter: true, replaces: "I" });
  assert.deepEqual(done(ev).map((d) => d.words), [["HI"]], "the old sentence ended with what it had");
  assert.deepEqual(s.words, ["J"], "the J starts the next sentence and takes nothing back from it");

  s.finish();
  s.sign({ label: "yes" });
  s.finish();
  s.sign({ label: "no", replaces: "yes" });
  assert.deepEqual(s.words, ["no"], "after Done: a replacing whole word is just added");
});

test("a slow J after a long-held I is one sentence, not \"I.\" then \"J.\"", () => {
  // The I is read after 10 frames; the hand holds it 1.3 s in all, then draws a slow (1.5 s) J.
  // The J is read more than 2 s after the I. Before this fix the page read "I." aloud as its
  // own sentence, then "J." (checked against the old pipeline.js). Now, while the pinky moves,
  // the pipeline leaves out.live empty, so the page's own "forming" check keeps the sentence
  // open (grace). out.moving says the same thing directly.
  const run = (passMoving) => {
    const pipeline = createPipeline({ recognizer: createRecognizer("rules") });
    let t = 0;
    const s = createSentenceBuilder({ now: () => t });
    const ev = [];
    let sawMoving = false;
    for (const f of [...signJ(SHAPES.I, { holdFrames: 40, frames: 45 }), ...gone(100)]) {
      if (!f.hand) pipeline.resetMotion();
      const out = pipeline.handle({ hand: f.hand, worldHand: null, handedness: f.hand ? "Right" : null, face: null, pose: null, aspect: 1, t });
      sawMoving = sawMoving || out.moving;
      const g = out.guess && out.guess.label;
      const info = { hand: !!f.hand, forming: !!g && g !== out.live };
      if (passMoving) info.moving = out.moving;
      ev.push(...(out.emitted ? s.sign(out.emitted) : s.frame(info)));
      t += 33;
    }
    assert.deepEqual(pipeline.words, ["J"]);
    assert.ok(sawMoving);
    return done(ev).map((d) => d.text);
  };
  assert.deepEqual(run(false), ["J."], "the page as it is today");
  assert.deepEqual(run(true), ["J."], "a page that also passes out.moving");
  // A held I that never moves is not "moving": its live reading stays.
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  const outs = holdStill(SHAPES.I, 40).map((f, i) => p.handle({ hand: f.hand, worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t: i * 33 }));
  assert.ok(outs.every((o) => !o.moving));
  assert.equal(outs.at(-1).live, "I");
});

test("the same word signed twice on purpose is kept twice; a held sign is kept once", () => {
  const taught = [0, 1, 2].map(() => ({ w: "milk", v: featuresWorld(rotate(SHAPES["Open hand"](), 180), "Right") }));
  const p = pageWithSentence(createRecognizer("rules"), { taughtSamples: () => taught });
  p.play(holdStill(SHAPES["Open hand"], 150));                       // held for 5 s
  assert.deepEqual(p.sentence.words.length ? p.sentence.words : done(p.events)[0].words, ["milk"]);

  const q = pageWithSentence(createRecognizer("rules"), { taughtSamples: () => taught });
  // Signed, hand away 0.66 s, signed again. Before the fix the second one was dropped (taught
  // signs waited 2.5 s between repeats, longer than the 2 s pause, so "milk milk" could never
  // be one sentence).
  q.play(holdStill(SHAPES["Open hand"], 14)).play(gone(20)).play(holdStill(SHAPES["Open hand"], 14));
  assert.deepEqual(q.sentence.words, ["milk", "milk"], "signed again after the hand left: kept");
  // A flicker shorter than 10 frames (here 3) inside a held taught sign is not a second sign.
  const f = pageWithSentence(createRecognizer("rules"), { taughtSamples: () => taught });
  f.play(holdStill(SHAPES["Open hand"], 20)).play(gone(3)).play(holdStill(SHAPES["Open hand"], 20));
  assert.deepEqual(f.sentence.words, ["milk"]);

  // A held letter, with a 1-frame tracking drop in the middle, is still one letter.
  const r = pageWithSentence(sayReader());
  r.play(drop(holdStill(SHAPES.B, 60, { say: "A" }), [30]));
  assert.deepEqual(r.sentence.words, ["A"]);
});

test("time going backwards or jumping far ahead: no crash, no stuck sentence, never two dones", () => {
  let t = 100000;
  const s = createSentenceBuilder({ now: () => t });
  s.sign({ label: "hello" });
  t = 50000;                                   // the clock went back 50 s
  const ev = [];
  for (let i = 0; i < 30; i++) { t += 100; ev.push(...s.tick()); }
  assert.equal(done(ev).length, 1, "ends about 2 s later, not 52 s later");
  assert.equal(done(ev)[0].reason, "pause");

  s.sign({ label: "yes" });
  t += 10 * 60 * 1000;                         // the tab was hidden for 10 minutes
  const back = [...s.frame({ hand: true }), ...s.tick(), ...s.finish()];
  assert.equal(done(back).length, 1);
  assert.equal(done(back)[0].reason, "pause", "it was a pause, not the 30 s limit");
  assert.deepEqual(s.tick(), []);

  // A sign that comes in right after the jump starts a fresh sentence.
  s.sign({ label: "please" });
  t += 60000;
  const late = s.sign({ label: "thank you" });
  assert.deepEqual(done(late).map((d) => d.words), [["please"]]);
  assert.deepEqual(s.words, ["thank you"]);

  // The pipeline: time running backwards does not crash or make a letter out of nowhere,
  // and a J drawn afterwards is still read.
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  const feed = (frames, t0) => frames.map((f, i) => p.handle({ hand: f.hand, worldHand: null, handedness: "Right", face: null, pose: null, aspect: 1, t: t0 + i * 33 }));
  feed(signJ(SHAPES.I, { frames: 12 }).slice(0, 10), 50000);
  const out = feed(signJ(SHAPES.I), 1000);
  assert.deepEqual(out.filter((o) => o.emitted).map((o) => o.emitted.label).filter((l) => l !== "I"), ["J"]);
  feed(signJ(SHAPES.I), 1e9);
  assert.equal(p.words.filter((w) => w.includes("J")).length >= 1, true);
});

test("tidy-up: capitals, a lone i, empty, spaces, apostrophes, and stray values", () => {
  assert.equal(tidySentence(["CAT"]), "CAT.");
  assert.equal(tidySentence(["JOE", "hello"]), "JOE hello.");
  assert.equal(tidySentence(["i"]), "I.");
  assert.equal(tidySentence(["hello", "i"]), "Hello I.");
  assert.equal(tidySentence([]), "");
  assert.equal(tidySentence(undefined), "");
  assert.equal(tidySentence(["  ", ""]), "");
  assert.equal(tidySentence(["hello  ", "  you "]), "Hello you.");
  assert.equal(tidySentence(["i'm", "here"]), "I'm here.");
  assert.equal(tidySentence(["i’m", "here"]), "I’m here.", "curly apostrophe too");
  assert.equal(tidySentence(["don't", "i'll"]), "Don't I'll.");
  assert.equal(tidySentence(["it's"]), "It's.", "only a lone i changes, not words that start with i");
  assert.equal(tidySentence([null, "hi", undefined]), "Hi.", "no 'null' or 'undefined' in a sentence");
  assert.equal(tidySentence(["where?"]), "Where?");
});

// =====================================================================
// J and Z
// =====================================================================

test("one to three dropped frames in the middle of a J or Z do not cancel it (page behavior included)", () => {
  const cases = [
    ["J, 1 frame lost on the way down", () => drop(signJ(), [9])],
    ["J, 1 frame lost at the bottom", () => drop(signJ(), [16])],
    ["J, 2 frames lost in the hook", () => drop(signJ(), [19, 20])],
    ["J, 3 frames lost in the hook", () => drop(signJ(), [18, 19, 20])],
    ["Z, 1 frame lost", () => drop(signZ(), [15])],
    ["Z, 3 frames lost", () => drop(signZ(), [14, 15, 16])]
  ];
  for (const [name, make] of cases) {
    const p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
    p.play(make());
    assert.ok(p.emitted.some((e) => e.label === "J" || e.label === "Z"), name + ": " + JSON.stringify(p.emitted));
  }
  // At 15 frames a second, one lost frame is 67 ms.
  const slow = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }), dt: 67 });
  slow.play(drop(signJ(SHAPES.I, { frames: 12, holdFrames: 2 }), [8]));
  assert.ok(slow.emitted.some((e) => e.label === "J"), JSON.stringify(slow.emitted));
});

test("a longer loss still breaks the movement, and another hand does not continue it", () => {
  // 8 lost frames (about 0.26 s) in the hook: no J from the two halves.
  const p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
  p.play(drop(signJ(), [14, 15, 16, 17, 18, 19, 20, 21]));
  assert.ok(!p.emitted.some((e) => e.label === "J"), JSON.stringify(p.emitted));
  // The left hand takes over mid-J, somewhere else in the picture (no frame lost): the movement starts over.
  // (Changed Dec 13: the same place with another name is now the same hand, renamed while the wrist turns.)
  const q = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
  const frames = signJ();
  q.play(frames.slice(0, 14)).play(frames.slice(14).map((f) => ({ ...f, side: "Left", hand: f.hand.map((p) => ({ ...p, x: p.x + 0.3 })) })));
  assert.ok(!q.emitted.some((e) => e.label === "J"), JSON.stringify(q.emitted));
});

test("a dropped frame right after a J does not make the I shape count again", () => {
  const p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
  const j = signJ();
  const tip = j.at(-1).hand[PINKY];
  p.play(j).play(holdStill(SHAPES.I, 3, { at: tip })).play(gone(1)).play(holdStill(SHAPES.I, 40, { at: tip }));
  assert.deepEqual(p.emitted.map((e) => e.label), ["I", "J"]);
});

test("J-O, Z-O-E, J first in a sentence, J right after a whole word, and two J's in a row", () => {
  const letters = (L, n = 12, shape = SHAPES.B) => holdStill(shape, n, { say: L });
  // J-O and Z-O-E.
  let p = pageWithSentence(sayReader());
  p.play(signJ(SHAPES.I, { holdFrames: 12, say: "I" })).play(letters("O"));
  assert.deepEqual(p.sentence.words, ["JO"]);
  p = pageWithSentence(sayReader());
  p.play(signZ(POINTING, { holdFrames: 12, say: "D" })).play(letters("O")).play(letters("E"));
  assert.deepEqual(p.sentence.words, ["ZOE"]);
  // J first in a sentence, after a finished one.
  p.play(gone(90));
  assert.deepEqual(done(p.events).map((d) => d.text), ["ZOE."]);
  p.play(signJ(SHAPES.I, { holdFrames: 12, say: "I" }));
  assert.deepEqual(p.sentence.words, ["J"]);
  // J right after a whole (taught) word.
  const taught = [0, 1, 2].map(() => ({ w: "milk", v: featuresWorld(rotate(SHAPES["Open hand"](), 180), "Right") }));
  p = pageWithSentence(createRecognizer("rules"), { taughtSamples: () => taught });
  p.play(holdStill(SHAPES["Open hand"], 12)).play(gone(3)).play(signJ(SHAPES.I, { holdFrames: 12 }));
  assert.deepEqual(p.sentence.words, ["milk", "J"]);
  // Two J's in a row: J, the hand goes back up (still in the I shape), J again.
  p = pageWithSentence();
  const first = signJ(SHAPES.I, { holdFrames: 6 });
  const end = first.at(-1).hand[PINKY];
  const start = { x: 0.5, y: 0.35 };
  const up = trace(SHAPES.I, resample(polyline([[(start.x - end.x) / 0.15, (start.y - end.y) / 0.15]], 10), 10), { at: end });
  p.play(first).play(up).play(signJ(SHAPES.I, { holdFrames: 6 }));
  assert.deepEqual(p.pipeline.words, ["JJ"], JSON.stringify(p.emitted));
  assert.deepEqual(p.sentence.words, ["JJ"]);
});

test("left hand, a tiny far-away hand, and a hand partly leaving the picture during the hook", () => {
  // Left hand, reported as "Left" by the tracker.
  let p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }), side: "Left" });
  p.play(signJ(() => mirror(SHAPES.I())));
  assert.ok(p.emitted.some((e) => e.label === "J"));
  // A tiny hand: palm 2.5% of the picture width (about 16 pixels on a 640 pixel camera),
  // with tracker jitter of 1 pixel, which is 6% of a palm at this size.
  const random = seeded(7);
  const tiny = signJ(SHAPES.I, { size: 0.025, at: { x: 0.3, y: 0.3 } }).map((f) => ({
    hand: f.hand.map((q) => ({ ...q, x: q.x + (random() - 0.5) * 2 / 640, y: q.y + (random() - 0.5) * 2 / 640 })) }));
  p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
  p.play(tiny);
  assert.ok(p.emitted.some((e) => e.label === "J"), "tiny hand: " + JSON.stringify(p.emitted));
  // The hook runs past the bottom edge: the tracker still reports points (y above 1).
  p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
  p.play(signJ(SHAPES.I, { at: { x: 0.5, y: 0.88 } }));
  assert.ok(p.emitted.some((e) => e.label === "J"), "past the edge: " + JSON.stringify(p.emitted));
  // The hand is lost for good partway through the hook: no crash, no J from half a hook,
  // and no stray letter other than the I it was holding.
  for (const cut of [14, 18]) {
    p = page({ pipeline: createPipeline({ recognizer: createRecognizer("rules") }) });
    const frames = signJ();
    p.play([...frames.slice(0, cut), ...gone(40)]);
    assert.ok(p.emitted.every((e) => e.label === "I" || e.label === "J"), JSON.stringify(p.emitted));
  }
});

// ---------- the seeded test bench ----------
test("test bench (made-up paths): false J and Z stay rare, true J and Z stay found at 15, 20 and 30 fps", () => {
  // Loose bounds, so a small change in the code does not break this, but a return to the old
  // false-J rate (about 28 of 100 for fast wandering) does. Exact numbers: run
  //   node tests/helpers/motion-harness.mjs
  const n = 50;
  let wanderJ = 0;
  for (const seed of [1, 2]) {
    wanderJ += falseRate("J", "wander", { seed, count: n });
    for (const kind of ["drift", "shake"]) {
      assert.ok(falseRate("J", kind, { seed, count: n }) <= 3, "false J, " + kind);
      assert.ok(falseRate("Z", kind, { seed, count: n }) <= 3, "false Z, " + kind);
    }
    assert.ok(falseRate("Z", "wander", { seed, count: n }) <= 5, "false Z, wander");
  }
  assert.ok(wanderJ <= 22, "false J, fast wander: " + wanderJ + " of " + 2 * n);
  for (const fps of [15, 20, 30]) {
    assert.ok(trueRate("J", { seed: 3, count: 30, fps, noise: 0.05, tiltDeg: 15, holdMs: [0, 200] }) >= 28, "true J at " + fps);
    assert.ok(trueRate("Z", { seed: 3, count: 30, fps, noise: 0.05 }) >= 28, "true Z at " + fps);
  }
});
