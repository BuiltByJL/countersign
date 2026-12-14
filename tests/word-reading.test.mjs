// Words and letters together (Dec 13): which frames are read as a word, when a word is believed, when
// letters win, and the J read from the wrist roll. All hands here are made up; the numbers measured on
// real clips are in eval/DEVIATIONS.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPipeline } from "../src/signs/pipeline.js";
import { createRecognizer } from "../src/signs/recognizer.js";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { createSentenceBuilder } from "../src/signs/sentence.js";
import { createSignWindows } from "../src/signs/sign-windows.js";
import { createWordReader } from "../src/signs/word-reader.js";
import { judgeWord } from "../src/signs/word-rule.js";
import { COUNTER_WORDS, frameHasHand, pickFrames } from "../src/signs/counter-signs.js";
import { frameArray, stretchFor } from "../src/signs/whole-signs.js";
import { createSignLog, wantsSignLog } from "../src/signs/sign-log.js";
import { SHAPES, handAt, mirror } from "./helpers/fake-hand.mjs";

// ---------- J by wrist roll ----------
const turn = (hand, deg) => {           // the wrist rolls: the hand turns about its own long axis
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return hand.map((p) => ({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c }));
};
// holdMs of the I, then a roll of rollMs, then the turned hand stays up. The made-up hand, as built, is a
// right hand with its palm to the camera when mirrored; `back` starts it with the back to the camera.
function rollJ({ fps = 30, degrees = 160, holdMs = 500, rollMs = 350, endMs = 400, left = false, back = false, label = () => null, bodySide } = {}) {
  const dt = 1000 / fps, frames = [], total = holdMs + rollMs + endMs;
  for (let t = 0; t < total; t += dt) {
    const k = Math.max(0, Math.min(1, (t - holdMs) / rollMs)), deg = (back ? degrees : 0) + (back ? -degrees : degrees) * k;
    let hand = turn(SHAPES.I(), deg);
    if (!left) hand = mirror(hand);
    frames.push({ hand: handAt(hand, { x: 0.5, y: 0.35 + 0.1 * k }, 0.15), worldHand: null, aspect: 1, face: null, pose: null, t,
      handedness: label(k) ?? (left ? "Left" : "Right"), bodySide: bodySide === undefined ? (left ? "left" : "right") : bodySide });
  }
  return frames;
}
function play(frames, words = false) {
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  let side = null;
  for (const f of frames) {
    if (f.handedness !== side) p.resetMotion();      // as the page does
    side = f.handedness;
    p.handle({ ...f, words });
  }
  return p.words.join(" ");
}

test("a J drawn by rolling the wrist is read as J, and the I it started from is taken back", () => {
  for (const fps of [12, 15, 20, 30]) for (const left of [false, true]) for (const words of [false, true]) {
    assert.equal(play(rollJ({ fps, left, holdMs: fps < 20 ? 1000 : 500 }), words), "J", JSON.stringify({ fps, left, words }));
  }
});

test("a careful signer may stop turning just past edge-on: still a J", () => {
  for (const degrees of [102, 110, 130, 180]) assert.equal(play(rollJ({ degrees })), "J", degrees + " degrees");
});

test("the tracker renaming the hand in mid-roll does not lose the J", () => {
  assert.equal(play(rollJ({ label: (k) => (k > 0.4 ? "Left" : "Right") })), "J");
});

test("turning the hand the other way into an I is an I, not a J, when the body shows which hand it is", () => {
  assert.equal(play(rollJ({ back: true, holdMs: 100, endMs: 600 })), "I");
  assert.equal(play(rollJ({ back: true, holdMs: 100, endMs: 600, left: true })), "I");
});

test("an I that is only held, or a roll of a closed hand, gives no J", () => {
  assert.equal(play(rollJ({ holdMs: 900, rollMs: 1, endMs: 0 })), "I");
  const fist = rollJ().map((f, i, all) => {
    const k = Math.max(0, Math.min(1, (f.t - 500) / 350));
    return { ...f, hand: handAt(mirror(turn(SHAPES.A(), 160 * k)), { x: 0.5, y: 0.4 }, 0.15) };
  });
  assert.ok(!play(fist).includes("J"));
});

// ---------- letters next to words ----------
const still = (shape, n, t0, at = { x: 0.5, y: 0.35 }, move = 0) => Array.from({ length: n }, (_, i) => ({
  hand: handAt(shape(), { x: at.x + move * i, y: at.y }, 0.15), worldHand: null, aspect: 1, face: null, pose: null,
  handedness: "Right", bodySide: "right", t: t0 + i * 33 }));

test("with words on, a hand travelling fast leaves no letter; a hand holding still does", () => {
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  for (const f of still(SHAPES.L, 20, 0, { x: 0.1, y: 0.35 }, 0.03)) p.handle({ ...f, words: true });
  assert.deepEqual(p.words, []);
  for (const f of still(SHAPES.L, 18, 700, { x: 0.7, y: 0.35 })) p.handle({ ...f, words: true });
  assert.deepEqual(p.words, ["L"]);
});

test("with words on, a letter must be held 0.33 s at any frame rate; with words off the old 10 frames stand", () => {
  const letters = (fps, ms, words) => {
    const p = createPipeline({ recognizer: createRecognizer("rules") });
    for (let t = 0; t < ms; t += 1000 / fps) p.handle({ ...still(SHAPES.L, 1, t)[0], words });
    return p.words.join("");
  };
  for (const fps of [12, 20, 30, 60]) {
    assert.equal(letters(fps, 270, true), "", fps + " fps, too short");
    assert.equal(letters(fps, 480, true), "L", fps + " fps, long enough");
  }
  assert.equal(letters(60, 200, false), "L");
});

test("after a word, its last hand shape is not read as a letter until the hand goes elsewhere", () => {
  const p = createPipeline({ recognizer: createRecognizer("rules") });
  for (const f of still(SHAPES.V, 3, 0)) p.handle({ ...f, words: true });
  p.afterWord(99);
  for (const f of still(SHAPES.V, 60, 100)) p.handle({ ...f, words: true });
  assert.deepEqual(p.words, []);
  for (const f of still(SHAPES.V, 18, 2100, { x: 0.75, y: 0.35 })) p.handle({ ...f, words: true });
  assert.deepEqual(p.words, ["V"]);
});

test("with words on, a hand resting low under the shoulders is not read as a letter", () => {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  pose[11] = { x: 0.65, y: 0.45, z: 0 }; pose[12] = { x: 0.35, y: 0.45, z: 0 };
  const read = (y, words) => {
    const p = createPipeline({ recognizer: createRecognizer("rules") });
    for (const f of still(SHAPES.L, 20, 0, { x: 0.5, y })) p.handle({ ...f, pose, words });
    return p.words.join("");
  };
  assert.equal(read(0.35, true), "L");
  assert.equal(read(0.7, true), "");
  assert.equal(read(0.7, false), "L");     // only with words on
});

test("letters read inside a word sign are taken back; earlier ones stay", () => {
  const b = createCaptionBuilder({ stableFrames: 1 });
  b.push({ label: "H", kind: "letter" }, 0); b.push({ label: "I", kind: "letter" }, 300);
  b.push({ label: "D", kind: "letter" }, 900);
  assert.deepEqual(b.words, ["HID"]);
  assert.equal(b.dropLetters(800), 1);
  assert.deepEqual(b.words, ["HI"]);
  b.motion("water", 1500);
  assert.equal(b.dropLetters(0), 0);                // a whole word is never taken back this way
  assert.deepEqual(b.words, ["HI", "water"]);

  let now = 0;
  const s = createSentenceBuilder({ now: () => now });
  s.sign({ label: "H" }); now = 300; s.sign({ label: "I", joinLetter: true }); now = 900; s.sign({ label: "D", joinLetter: false });
  const [e] = s.dropLetters(800);
  assert.equal(e.text, "HI");
  assert.deepEqual(s.dropLetters(5000), []);
  s.dropLetters(0);
  assert.equal(s.active, false);
});

// ---------- which frames ----------
const at = (x, y = 0.5) => [{ x, y }];
function feed(w, list) { const out = []; for (const [t, wrists] of list) { const r = w.push({ t, wrists, data: t }); if (r) out.push(r); } return out; }
const run = (t0, t1, f) => { const o = []; for (let t = t0; t < t1; t += 33) o.push([t, f(t)]); return o; };

test("windows: a sign ends when the hands leave, and the read stops at the last hand frame", () => {
  const out = feed(createSignWindows({ tickMs: 1e9 }), [...run(0, 600, (t) => at(0.2 + t / 1500)), ...run(600, 1100, () => [])]);
  assert.equal(out.length, 1);
  assert.equal(out[0].reason, "hands-down");
  assert.ok(out[0].end < 600);
});

test("windows: a hand that only holds still (spelling) asks for nothing; a moving one is looked at while it goes on", () => {
  assert.equal(feed(createSignWindows(), run(0, 3000, () => at(0.5))).length, 0);
  const out = feed(createSignWindows(), run(0, 1500, (t) => at(0.5 + 0.2 * Math.sin(t / 120))));
  assert.ok(out.some((w) => w.reason === "tick"));
});

test("windows: a stop asks, but keeps the sign open; cut() starts the next one", () => {
  const w = createSignWindows({ tickMs: 1e9 });
  const out = feed(w, [...run(0, 500, (t) => at(0.2 + t / 1500)), ...run(500, 900, () => at(0.53))]);
  assert.deepEqual(out.map((o) => o.reason), ["hold"]);
  const more = feed(w, [...run(900, 1300, (t) => at(0.53 + (t - 900) / 1500)), ...run(1300, 1700, () => [])]);
  assert.equal(more[0].start, 0);                    // not sure at the stop: the whole sign is read again
  const v = createSignWindows({ tickMs: 1e9 });
  feed(v, [...run(0, 500, (t) => at(0.2 + t / 1500)), ...run(500, 900, () => at(0.53))]);
  v.cut(700);
  const next = feed(v, [...run(900, 1300, (t) => at(0.53 + (t - 900) / 1500)), ...run(1300, 1700, () => [])]);
  assert.ok(next[0].start > 700);
});

// ---------- is it a word ----------
const LABELS = [...COUNTER_WORDS.filter((w) => !["help", "bathroom", "eat", "more"].includes(w)), "potty", "every", "zebra"];
const contest = (o) => ({ labels: LABELS, probs: LABELS.map((l) => o[l] || 0) });
const shares = (o) => COUNTER_WORDS.map((w) => o[w] || 0);

test("word rule: both readers must lean the same way", () => {
  assert.equal(judgeWord({ contest: contest({ water: 0.8 }), shares: shares({ water: 0.7 }) }).auto, true);
  assert.equal(judgeWord({ contest: contest({ zebra: 0.9 }), shares: shares({ water: 0.94 }) }).auto, false);   // a sign outside the 39
  assert.equal(judgeWord({ contest: contest({ water: 0.64 }), shares: shares({ water: 0.64 }), reason: "tick" }).auto, false);
  assert.equal(judgeWord({}).word, null);
});

test("word rule: help, bathroom, and eat or food", () => {
  assert.equal(judgeWord({ contest: contest({ potty: 0.8 }), shares: shares({ bathroom: 0.6 }) }).word, "bathroom");
  const help = judgeWord({ contest: contest({ every: 0.8 }), shares: shares({ help: 0.9 }) });
  assert.ok(help.auto && help.word === "help");
  assert.equal(judgeWord({ contest: contest({ zebra: 0.8 }), shares: shares({ help: 0.9 }) }).auto, false);
  assert.equal(judgeWord({ contest: contest({ food: 0.9 }), shares: shares({ food: 0.4, eat: 0.4 }) }).word, "eat or food");
  assert.equal(judgeWord({ shares: shares({ eat: 0.5, food: 0.45 }) }).word, "eat or food");
});

test("word rule: our reader alone must be surer, and an unsure word is only offered", () => {
  assert.equal(judgeWord({ shares: shares({ milk: 0.8 }) }).auto, false);
  assert.deepEqual(judgeWord({ shares: shares({ milk: 0.8 }) }).offers.map((x) => x.word), ["milk"]);
  assert.equal(judgeWord({ shares: shares({ thankyou: 0.92 }) }).word, "thank you");
  assert.equal(judgeWord({ shares: shares({ thankyou: 0.92 }) }).auto, true);
});

// ---------- the word reader ----------
function reader({ word = "water", p = 0.93, letters = [], slow = false } = {}) {
  const heard = [], offers = [], log = [];
  const r = createWordReader({ counter: { run: async () => { if (slow) await new Promise((ok) => setTimeout(ok, 5)); return { shares: shares({ [word]: p }) }; } },
    lettersSince: (t) => letters.filter((l) => l.t >= t), heard: (w) => heard.push(w), offer: (o) => offers.push(o), log: (e) => log.push(e) });
  return { r, heard, offers, log };
}
async function sign(r, t0 = 0) {
  let busy = null;
  for (const [t, wrists] of [...run(t0, t0 + 700, (u) => at(0.2 + (u - t0) / 1500)), ...run(t0 + 700, t0 + 1100, () => [])]) busy = r.push({ t, wrists, data: t }) || busy;
  for (let i = 0; i < 50; i++) await new Promise((ok) => setTimeout(ok, 1));
}

test("a sure word is heard once, with no tap", async () => {
  const x = reader();
  await sign(x.r);
  assert.deepEqual(x.heard.map((h) => h.word), ["water"]);
  assert.equal(x.offers.length, 0);
});

test("a fast camera is thinned to about 30 pictures a second, what the readers learned from", async () => {
  let seen = 0;
  const r = createWordReader({ contest: { labels: LABELS, run: async (f) => { seen = f.length; return { scores: contest({ water: 1 }).probs }; } } });
  for (let t = 0; t < 1200; t += 1000 / 60) r.push({ t, wrists: t < 700 ? at(0.2 + t / 1500) : [], data: t });
  await new Promise((ok) => setTimeout(ok, 10));
  assert.ok(seen > 0 && seen <= 23, String(seen));
});

test("an unsure word is offered, not added", async () => {
  const x = reader({ p: 0.75 });
  await sign(x.r);
  assert.equal(x.heard.length, 0);
  assert.deepEqual(x.offers.map((o) => o.map((i) => i.word)), [["water"]]);
});

test("letters in the same stretch: with both readers a very sure word still wins, a middling one loses, and no buttons appear", async () => {
  const both = async (p, letters) => {
    const heard = [], offers = [];
    const r = createWordReader({ contest: { labels: LABELS, run: async () => ({ scores: contest({ water: p, zebra: 1 - p }).probs }) },
      counter: { run: async () => ({ shares: shares({ water: p }) }) }, lettersSince: () => letters, heard: (w) => heard.push(w), offer: (o) => offers.push(o) });
    await sign(r);
    assert.equal(offers.length, 0);
    return heard.length;
  };
  const J = [{ label: "J", moving: true }], HI = [{ label: "H" }, { label: "I" }];
  assert.equal(await both(0.7, J), 0);
  assert.equal(await both(0.7, HI), 0);
  assert.equal(await both(0.9, HI), 1);
});

test("our reader alone: any letter in the stretch beats the word, and a running sign is not read", async () => {
  const x = reader({ letters: [{ label: "H", t: 100 }] });
  await sign(x.r);
  assert.equal(x.heard.length, 0);
  const y = reader();
  for (const [t, wrists] of run(0, 1500, (u) => at(0.5 + 0.2 * Math.sin(u / 120)))) y.r.push({ t, wrists, data: t });
  await new Promise((ok) => setTimeout(ok, 10));
  assert.equal(y.log.length, 0);
});

test("a sign that ends while another is being read is read too, and reset drops what is waiting", async () => {
  const x = reader({ slow: true });
  const a = sign(x.r, 0), b = sign(x.r, 3000);
  await Promise.all([a, b]);
  assert.equal(x.heard.length, 2);
  const y = reader({ slow: true });
  const c = sign(y.r, 0);
  y.r.reset();
  await c;
  assert.equal(y.heard.length, 0);
});

// ---------- our reader's input ----------
test("our reader gets 32 frames, only ones with a hand, spread over the sign", () => {
  const hand = (x) => Array.from({ length: 21 }, () => ({ x, y: 0.5, z: 0 }));
  const frames = [frameArray({}), ...Array.from({ length: 64 }, (_, i) => frameArray({ rightHand: hand(i / 64) })), frameArray({})];
  assert.equal(frameHasHand(frames[0]), false);
  const block = pickFrames(frames), x = (i) => block[(i * 543 + 522) * 3];
  assert.equal(block.length, 32 * 543 * 3);
  assert.ok(Math.abs(x(0) - 1 / 64) < 1e-6 && Math.abs(x(31) - 63 / 64) < 1e-6);
  assert.equal(pickFrames([frameArray({})]), null);
  assert.equal(COUNTER_WORDS.length, 39);
});

test("a wide webcam picture is stretched back to the upright phone shape the readers learned from", () => {
  assert.equal(stretchFor(480, 640), 1);
  assert.ok(Math.abs(stretchFor(1280, 720) - 64 / 27) < 1e-9);
  assert.equal(stretchFor(0, 0), 1);
  const a = frameArray({ rightHand: Array.from({ length: 21 }, () => ({ x: 0.6, y: 0.3, z: 0 })), stretch: 2 });
  assert.ok(Math.abs(a[522 * 3] - 0.7) < 1e-6 && Math.abs(a[522 * 3 + 1] - 0.3) < 1e-6);
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /stretch: stretchFor\(video\.videoWidth, video\.videoHeight\)/);
});

// ---------- the developer check and the page ----------
test("the sign log is off without ?signlog=1, keeps 20 seconds and no face points", () => {
  assert.equal(wantsSignLog(""), false);
  assert.equal(wantsSignLog("?signlog=1"), true);
  const log = createSignLog();
  for (let t = 0; t < 30000; t += 100) log.frame({ ...still(SHAPES.I, 1, t)[0], face: [{ x: 0.123456, y: 0, z: 0 }] }, { guess: { label: "I" } });
  const s = log.snapshot();
  assert.equal(s.frames.length, 201);
  assert.ok(!JSON.stringify(s).includes("0.1234") && !("face" in s.frames[0]));
  assert.equal(s.frames[0].guess, "I");
});

test("the page: words are on unless turned off, the switch is under the camera, and letters are never paused", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const box = html.slice(html.indexOf('id="wordsBox"'), html.indexOf('class="cam-actions"'));
  assert.match(box, /id="wholeSignSwitch" checked/);
  assert.match(html, /localStorage\.getItem\(WORDS_KEY\) \|\| "on"/);
  assert.match(html, /if \(words\.on\) loadWords\(\);/);
  assert.match(html, /id="signLogBtn" class="quiet" hidden/);
  assert.doesNotMatch(html, /segmenter/);
});
