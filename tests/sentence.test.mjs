import { test } from "node:test";
import assert from "node:assert/strict";
import { createSentenceBuilder, tidySentence } from "../src/signs/sentence.js";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";

// A fake clock: tests move time by hand, nothing waits.
function clock(start = 1000) {
  let t = start;
  return { now: () => t, go: (ms) => { t += ms; return t; } };
}
const word = (label) => ({ label, joinLetter: false });
const letter = (label, join) => ({ label, joinLetter: !!join });
const done = (events) => events.filter((e) => e.type === "done");
const last = (events) => events[events.length - 1];

test("signs build one sentence and each one sends an update", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  assert.equal(s.active, false);
  let ev = s.sign(word("hello"));
  assert.deepEqual(ev, [{ type: "update", text: "hello", words: ["hello"] }]);
  c.go(500);
  ev = s.sign(word("thank you"));
  assert.equal(last(ev).text, "hello thank you");
  assert.equal(s.active, true);
  assert.equal(done(ev).length, 0);
});

test("a pause with no new sign ends the sentence once, with the whole text", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, now: c.now });
  s.sign(word("hello"));
  c.go(400); s.sign(word("thank you"));
  c.go(1999);
  assert.deepEqual(s.tick(), []);
  c.go(1);
  const ev = s.tick();
  assert.equal(ev.length, 1);
  assert.deepEqual(ev[0], { type: "done", text: "Hello thank you.", raw: "hello thank you", words: ["hello", "thank you"], reason: "pause" });
  assert.equal(s.active, false);
  c.go(5000);
  assert.deepEqual(s.tick(), [], "done fires only once");
});

test("no hand in view counts as a pause too", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, now: c.now });
  s.sign(word("yes"));
  let ev = [];
  for (let i = 0; i < 70; i++) { c.go(33); ev = ev.concat(s.frame({ hand: false, forming: false })); }
  assert.equal(done(ev).length, 1);
  assert.equal(done(ev)[0].text, "Yes.");
});

test("a hand held still on an old shape does not keep the sentence open", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, now: c.now });
  s.sign(word("please"));
  let ev = [];
  for (let i = 0; i < 70; i++) { c.go(33); ev = ev.concat(s.frame({ hand: true, forming: false })); }
  assert.equal(done(ev).length, 1);
});

test("the Done button ends the sentence right away", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  c.go(100);
  const ev = s.finish();
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, "done");
  assert.equal(ev[0].reason, "done");
  assert.equal(ev[0].text, "Hello.");
  assert.deepEqual(s.finish(), [], "a second tap does nothing");
});

test("a sentence that runs too long ends at the time limit", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, maxMs: 30000, now: c.now });
  s.sign(word("hello"));
  const ev = [];
  // A new sign every second keeps the pause from ever firing.
  for (let i = 1; i <= 30; i++) { c.go(1000); ev.push(...s.sign(word("yes"))); }
  const d = done(ev);
  assert.equal(d.length, 1);
  assert.equal(d[0].reason, "max");
  assert.equal(d[0].words.length, 30, "the sign that arrives at the limit starts the next sentence");
  assert.equal(s.active, true);
  assert.deepEqual(s.words, ["yes"]);
});

test("the time limit also fires from a tick with no new sign", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 60000, maxMs: 30000, now: c.now });
  s.sign(word("hello"));
  c.go(29999); assert.deepEqual(s.tick(), []);
  c.go(1);
  assert.equal(s.tick()[0].reason, "max");
});

test("letters join into one fingerspelled word", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  c.go(600); s.sign(letter("C"));
  c.go(600); s.sign(letter("A", true));
  c.go(600); const ev = s.sign(letter("T", true));
  assert.equal(last(ev).text, "hello CAT");
  assert.deepEqual(s.words, ["hello", "CAT"]);
});

test("a letter still forming when the pause hits gets a short grace to finish the word", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, graceMs: 1500, now: c.now });
  s.sign(letter("C"));
  c.go(500); s.sign(letter("A", true));
  // The hand is moving into the next letter: the reader sees a new shape that is not steady yet.
  c.go(1900); assert.deepEqual(s.frame({ hand: true, forming: true }), []);
  c.go(200);  assert.deepEqual(s.frame({ hand: true, forming: true }), [], "past the pause, but a letter is forming");
  c.go(300);  const ev = s.sign(letter("T", true));
  assert.equal(done(ev).length, 0);
  assert.deepEqual(s.words, ["CAT"], "the word was finished, not cut off");
  c.go(2000);
  assert.equal(s.tick()[0].text, "CAT.");
});

test("the grace is short: a shape that never settles cannot hold the sentence open", () => {
  const c = clock();
  const s = createSentenceBuilder({ pauseMs: 2000, graceMs: 1500, now: c.now });
  s.sign(word("hello"));
  let ev = [];
  for (let i = 0; i < 200; i++) { c.go(33); ev = ev.concat(s.frame({ hand: true, forming: true })); }
  const d = done(ev);
  assert.equal(d.length, 1);
  assert.equal(d[0].reason, "pause");
});

test("a joined letter after Done starts a new word in the new sentence", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(letter("H")); s.sign(letter("I", true));
  s.finish();
  const ev = s.sign(letter("Y", true));
  assert.deepEqual(last(ev).words, ["Y"]);
});

test("Undo word removes the whole last word", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  s.sign(letter("C")); s.sign(letter("A", true));
  const ev = s.undo();
  assert.deepEqual(ev, [{ type: "update", text: "hello", words: ["hello"] }]);
  // A letter the caption builder still marks as joined must not stick to "hello".
  s.sign(letter("B", true));
  assert.deepEqual(s.words, ["hello", "B"]);
});

test("undoing every word leaves an empty sentence that never reads aloud", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  const ev = s.undo();
  assert.deepEqual(ev, [{ type: "update", text: "", words: [] }]);
  assert.equal(s.active, false);
  c.go(60000);
  assert.deepEqual(s.tick(), []);
  assert.deepEqual(s.finish(), []);
  assert.deepEqual(s.undo(), []);
});

test("an empty sentence produces no done event", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  assert.deepEqual(s.finish(), []);
  for (let i = 0; i < 100; i++) { c.go(100); assert.deepEqual(s.frame({ hand: false }), []); }
  assert.deepEqual(s.sign(null), []);
  assert.deepEqual(s.sign({ label: "  " }), []);
  assert.equal(s.active, false);
});

test("clear drops the sentence without reading it", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  assert.deepEqual(s.clear(), [{ type: "update", text: "", words: [] }]);
  c.go(10000);
  assert.deepEqual(s.tick(), []);
  assert.deepEqual(s.clear(), [], "clearing nothing sends nothing");
});

test("a replacing letter takes the place of the last letter in the word", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(letter("H")); s.sign(letter("I", true));
  // For example the reader first saw I, then the hand moved and it became J.
  const ev = s.sign({ label: "J", joinLetter: true, replaces: "I" });
  assert.deepEqual(last(ev).words, ["HJ"]);
});

test("a replacing letter can replace a one-letter word, and replaces: true works too", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  s.sign(letter("I"));
  s.sign({ label: "J", joinLetter: false, replaces: true });
  assert.deepEqual(s.words, ["hello", "J"]);
  s.sign(letter("O", true));
  assert.deepEqual(s.words, ["hello", "JO"], "the new letter still starts a word that can grow");
});

test("a replacing whole sign replaces the last word", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello")); s.sign(word("yes"));
  s.sign({ label: "no", joinLetter: false, replaces: "yes" });
  assert.deepEqual(s.words, ["hello", "no"]);
});

test("a replacing letter whose letter was already undone takes nothing else back", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("hello"));
  s.sign(letter("I"));
  s.undo();
  s.sign({ label: "J", joinLetter: false, replaces: "I" });
  assert.deepEqual(s.words, ["hello", "J"]);
});

test("the caption builder's own J event fits: I then J in one hold gives J", () => {
  const c = clock();
  const b = createCaptionBuilder();
  const s = createSentenceBuilder({ now: c.now });
  if (typeof b.motionLetter !== "function") return;   // older caption builder: nothing to check
  let holdStart = null;
  for (let i = 0; i < 12; i++) {
    const t = c.go(33);
    if (holdStart === null) holdStart = t;
    const out = b.push({ label: "I", kind: "letter" }, t);
    if (out.emitted) s.sign(out.emitted);
  }
  const t = c.go(100);
  s.sign(b.motionLetter("J", t, { onset: t - 50, holdStart }));
  assert.deepEqual(s.words, b.words);
  assert.deepEqual(s.words, ["J"]);
});

test("a replacing sign with nothing to replace is just added", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign({ label: "J", joinLetter: true, replaces: "I" });
  assert.deepEqual(s.words, ["J"]);
});

test("repeats are left to the caption builder: holding a sign gives one word", () => {
  const c = clock();
  const b = createCaptionBuilder();
  const s = createSentenceBuilder({ now: c.now });
  for (let i = 0; i < 120; i++) {
    const out = b.push({ label: "B", kind: "letter" }, c.go(33));
    if (out.emitted) s.sign(out.emitted);
  }
  assert.deepEqual(s.words, ["B"]);
});

test("the same sign twice, signed twice on purpose, is kept twice", () => {
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  s.sign(word("please"));
  c.go(1600); s.sign(word("please"));
  assert.deepEqual(s.words, ["please", "please"]);
});

test("tidy-up: capital first letter, a period, and i becomes I", () => {
  assert.equal(tidySentence(["hello"]), "Hello.");
  assert.equal(tidySentence(["thank you"]), "Thank you.");
  assert.equal(tidySentence(["i", "love you"]), "I love you.");
  assert.equal(tidySentence(["yes", "i"]), "Yes I.");
  assert.equal(tidySentence(["i'm", "here"]), "I'm here.");
  assert.equal(tidySentence(["where?"]), "Where?");
  assert.equal(tidySentence(["CAT"]), "CAT.");
  assert.equal(tidySentence([]), "");
});

test("tidy-up never adds, removes or reorders words", () => {
  // ASL order is kept as signed: this is not a translation into English grammar.
  const signed = ["store", "where", "milk"];
  const out = tidySentence(signed);
  assert.equal(out, "Store where milk.");
  const back = out.replace(/\.$/, "").toLowerCase().split(" ");
  assert.deepEqual(back, signed);
  const c = clock();
  const s = createSentenceBuilder({ now: c.now });
  for (const w of signed) s.sign(word(w));
  const d = s.finish()[0];
  assert.deepEqual(d.words, signed);
  assert.equal(d.raw, "store where milk");
});
