// Words and letters at the same time. Frames go in, accepted words and tap suggestions come out.
// The letter pipeline (pipeline.js) keeps running next to this; the two are settled here:
//   - a word that is sure enough wins, and the letters read during that sign are taken back
//   - but when the same stretch was clearly being spelled (two or more letters, or a J or Z), the word
//     must be extra sure (overSpelling; overLetter when only one letter was read), or the letters stay and the word is dropped
//   - with only our own reader loaded (the public copy), any letter in the stretch beats the word, and a sign
//     still under way is never read: that reader cannot say "none of these", so it gets fewer chances to be wrong
//   - the same word again right after itself is the tail of one sign, not a second one
// No page and no model in here: the two readers and the callbacks are passed in, so it runs in tests.
import { createSignWindows } from "./sign-windows.js";
import { judgeWord, WORD_RULE } from "./word-rule.js";
import { toProbabilities } from "./whole-signs.js";

export const WORD_READER = { repeatMs: 900, overLetter: 0.7, overSpelling: 0.8, queue: 3,
  minStepMs: 24 };   // both readers learned from video at about 30 pictures a second: a faster camera is thinned to that

// contest: { labels, run(frames) -> { scores } } or null. counter: { run(frames) -> { shares } } or null.
// lettersSince(t): the letters read since t, [{ label, moving }]. heard({ word, label, p, start, end }): put it in the
// caption. offer(list, end): show as buttons. log(entry): every read, for checking.
export function createWordReader({ contest = null, counter = null, lettersSince = () => [], heard = () => {}, offer = () => {},
    log = () => {}, windows = createSignWindows(), rule = WORD_RULE, options = {} } = {}) {
  const o = { ...WORD_READER, ...options };
  const alone = !contest;
  let queue = [], busy = null, usedUpTo = -Infinity, last = null, round = 0, fed = -Infinity;

  async function read(w) {
    const a = contest ? await contest.run(w.frames) : null;
    const b = counter ? await counter.run(w.frames) : null;
    const probs = a ? toProbabilities(a.scores) : null;
    return { ...judgeWord({ contest: probs ? { probs, labels: contest.labels } : null, shares: b ? b.shares : null, reason: w.reason }, rule),
      ms: { compile: a?.compileMs || 0, contest: a?.runMs || 0, counter: b?.runMs || 0 } };
  }

  async function settle(w, mine) {
    let offers = [];
    for (const part of [w, ...(w.tails || [])]) {
      if (part.start <= usedUpTo) continue;               // a word already used these frames
      const j = await read(part);
      if (mine !== round) return;                         // the camera stopped while reading
      const spelled = lettersSince(part.start);
      const bar = spelled.length >= 2 || spelled.some((l) => l.moving) ? o.overSpelling : spelled.length ? o.overLetter : 0;
      const spellingWins = j.p < bar || (alone && spelled.length > 0);
      const repeat = !!last && last.label === j.label && part.start - last.end < o.repeatMs;
      const result = !j.auto ? (j.offers.length ? "unsure" : "nothing") : repeat ? "repeat" : spellingWins ? "spelling" : "word";
      log({ t: part.end, start: part.start, end: part.end, reason: part.reason, frames: part.frames.length, word: j.word, p: j.p, need: j.need, result,
        offers: j.offers.map((x) => ({ word: x.word, p: x.p })), letters: spelled.map((l) => l.label).join(""), ms: j.ms });
      if (result === "word" || result === "repeat") {
        usedUpTo = part.end;
        windows.cut(part.end);
        last = { label: j.label, end: part.end };
        if (result === "word") heard({ word: j.word, label: j.label, p: j.p, start: part.start, end: part.end });
        return;
      }
      if (!offers.length && !spelled.length) offers = j.offers;
    }
    // Buttons only once the sign is over: a sign still under way may yet become sure.
    if (offers.length && w.reason === "hands-down" && !(last && w.start - last.end < o.repeatMs)) offer(offers, w.end);
  }

  async function work() {
    while (queue.length) {
      const w = queue.shift(), mine = round;
      try { await settle(w, mine); } catch (e) { log({ t: w.end, result: "error", error: String(e && e.message || e) }); }
    }
    busy = null;
  }

  return {
    get moving() { return windows.moving; },
    reset() { round++; queue = []; usedUpTo = fed = -Infinity; last = null; windows.reset(); },
    // Returns a promise while something is being read (tests wait for it), or null.
    push(frame) {
      if (frame.t >= fed && frame.t - fed < o.minStepMs) return busy;
      fed = frame.t;
      let w = windows.push(frame);
      if (w && alone && w.reason === "tick") w = null;
      if (w && !(w.reason === "tick" && busy)) {          // a look at a running sign can be skipped, an ended sign cannot
        queue.push(w);
        while (queue.length > o.queue) {
          const i = queue.findIndex((q) => q.reason !== "hands-down");
          queue.splice(i < 0 ? 0 : i, 1);
        }
        if (!busy) busy = work();
      }
      return busy;
    }
  };
}
