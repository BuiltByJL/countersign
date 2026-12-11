// Two bugs a code review found in the Dec 11 double-letter work (caption-builder.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCaptionBuilder } from "../src/signs/caption-builder.js";
import { createSentenceBuilder } from "../src/signs/sentence.js";

function hold(b, label, t0, frames = 10, step = 33) {
  let out = null;
  for (let i = 0; i < frames; i++) { const o = b.push(label ? { label, kind: "letter" } : null, t0 + i * step); if (o.emitted) out = o.emitted; }
  return out;
}

test("a J drawn from a held I gives J, even if the stroke looked like a double-letter hop", () => {
  const b = createCaptionBuilder();
  hold(b, "I", 0);                                   // I counted at about 300 ms
  assert.equal(b.text(), "I");
  assert.ok(b.repeatLetter("I", 700, 400));          // the J's first slide looked like a hop: "II"
  assert.equal(b.text(), "II");
  const out = b.motionLetter("J", 900, { onset: 650, holdStart: 0 });
  assert.equal(b.text(), "J");                       // not "IJ"
  assert.equal(out.replaces, "II");                  // both Is, so the sentence builder removes both too
});

test("the fix keeps a real II, and a J after a different word's letters still joins", () => {
  const b = createCaptionBuilder();
  hold(b, "S", 0); hold(b, "K", 400); hold(b, "I", 800);
  assert.ok(b.repeatLetter("I", 1500, 1200));
  assert.equal(b.text(), "SKII");
  hold(b, "N", 1700); hold(b, "G", 2100);
  assert.equal(b.text(), "SKIING");
});

test("a double from an earlier hold is not taken back by a J from a new hold", () => {
  const b = createCaptionBuilder();
  hold(b, "I", 0);
  b.repeatLetter("I", 700, 400);
  assert.equal(b.text(), "II");
  b.motionLetter("J", 3000, { onset: 2900, holdStart: 2500 });   // the hand changed shape in between
  assert.equal(b.text(), "II J");
});

test("after Undo word, the next letter starts a new word and is never dropped", () => {
  const b = createCaptionBuilder();
  hold(b, "A", 0); hold(b, "L", 400); hold(b, null, 800); hold(b, "L", 1200);
  assert.equal(b.text(), "ALL");
  b.breakWord();                                    // the Undo word button
  hold(b, null, 1600); hold(b, "L", 2000); hold(b, "O", 2400); hold(b, "V", 2800); hold(b, "E", 3200);
  assert.equal(b.words.at(-1), "LOVE");
});

test("the page's Undo word button also tells the sign pipeline to start a new word", async () => {
  const { readFile } = await import("node:fs/promises");
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(page, /sentenceUndo\.addEventListener\("click", \(\) => \{ pipeline\.breakWord\(\);/);
  const pipe = await readFile(new URL("../src/signs/pipeline.js", import.meta.url), "utf8");
  assert.match(pipe, /breakWord\(\) \{[^}]*builder\.breakWord\(\)/);
});

// Second review (Dec 11): the page shows the sentence builder by default ("Whole sentence"), and it only
// learns what was taken back from replaces. Both builders must end up with the same letters.
function both(prefix, { doubleAt = 300, jGap = 200, onsetBack = 100 } = {}) {
  const b = createCaptionBuilder(), s = createSentenceBuilder({ now: () => 0 });
  let t = 0;
  const feed = (e) => { if (e) s.sign(e); };
  for (const L of prefix) for (let i = 0; i < 10; i++) { feed(b.push({ label: L, kind: "letter" }, t).emitted); t += 33; }
  const holdStart = t - 330;
  feed(b.repeatLetter("I", t + doubleAt, t + doubleAt));
  feed(b.motionLetter("J", t + doubleAt + jGap, { onset: t + doubleAt + jGap - onsetBack, holdStart }));
  return { caption: b.text(), sentence: s.text() };
}

test("a J that takes back a double tells the sentence too: I, II, J reads J in both", () => {
  assert.deepEqual(both("I"), { caption: "J", sentence: "J" });
  assert.deepEqual(both("HI"), { caption: "HJ", sentence: "HJ" });
});

test("a late J after a double: the double goes, the first I stays, in both", () => {
  const r = both("HI", { doubleAt: 1300, jGap: 400, onsetBack: 0 });
  assert.equal(r.caption, "HIJ");
  assert.equal(r.sentence, r.caption);
});

// Third review (Dec 11): a J more than 1.5 s after the double does not join the word in the caption;
// the sentence view must not join it either.
test("a J long after a double starts a new word in both views: HI J, not HIJ", () => {
  const b = createCaptionBuilder(), s = createSentenceBuilder({ now: () => 0 });
  let t = 0;
  const feed = (e) => { if (e) s.sign(e); };
  for (const L of "HI") for (let i = 0; i < 10; i++) { feed(b.push({ label: L, kind: "letter" }, t).emitted); t += 33; }
  const holdStart = t - 330, iT = t - 33;
  feed(b.repeatLetter("I", iT + 400, iT + 400));
  feed(b.motionLetter("J", iT + 2600, { onset: iT + 2500, holdStart }));
  assert.equal(b.text(), "HI J");
  assert.equal(s.text(), b.text());
});
