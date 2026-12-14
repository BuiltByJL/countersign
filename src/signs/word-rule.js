// Is this stretch of frames a word, and how sure are we? Pure logic, tested in Node.
// Two readers look at the same frames:
//   contest  250 signs (whole-signs.js). It knows many signs, so it says "something else" well.
//   counter  our own, 39 counter words (counter-signs.js). It always leans toward one of its 39.
// Either may be missing (the contest file is not in the public copy). The numbers below were picked on
// tuning clips only and are written up in eval/DEVIATIONS.md (Dec 13).
import { COUNTER_WORDS } from "./counter-signs.js";
import { displayWord } from "./whole-signs.js";

export const WORD_RULE = {
  both: 0.6,          // both readers loaded: the average of their two shares must reach this
  contestOnly: 0.7,   // only the contest reader loaded
  counterOnly: 0.9,   // only ours loaded: stricter, because it cannot say "none of these"
  newWord: 0.85,      // help and more are not in the contest's 250: ours must reach this ...
  newWordOther: 0.6,  // ... and the contest reader must not be this sure of some other sign
  running: 0.12,      // a sign still under way ("tick") needs this much more certainty (contest reader loaded)
  offer: 0.45,        // at or above this an unsure word is offered as a button
  offerCounterOnly: 0.7
};
const NEW_WORDS = new Set(["help", "more"]);
// Signs of the contest's 250 that it tends to call these two, for want of the right word: no objection.
const STAND_INS = { help: ["every", "yourself"], more: ["kiss", "blow"] };
const EAT = COUNTER_WORDS.indexOf("eat"), FOOD = COUNTER_WORDS.indexOf("food");
const SAME_SIGN = { potty: "bathroom" };       // the contest list calls the same sign "potty"

// contest: { probs, labels } or null. shares: 39 numbers or null. reason: why the window was read.
// Returns { word, label, p, auto, need, offers: [{ word, label, p }] }; word is null when nothing fits.
export function judgeWord({ contest = null, shares = null, reason = "hands-down" } = {}, rule = WORD_RULE) {
  const extra = reason === "tick" ? rule.running : 0;
  const none = { word: null, label: null, p: 0, auto: false, offers: [] };
  if (!contest && !shares) return none;
  const known = new Map();                     // counter word -> contest share
  let other = { label: null, p: 0 };           // the contest's best sign outside the counter words
  const standIn = (word) => STAND_INS[word].includes(other.label);
  if (contest) contest.labels.forEach((name, i) => {
    const label = SAME_SIGN[name] || name, p = contest.probs[i];
    if (COUNTER_WORDS.includes(label)) known.set(label, Math.max(known.get(label) || 0, p));
    else if (p > other.p) other = { label, p };
  });
  const need = (contest && shares ? rule.both : contest ? rule.contestOnly : rule.counterOnly) + (contest ? extra : 0);
  const knownTop = Math.max(0, ...known.values());
  const list = COUNTER_WORDS.map((label, i) => {
    const ours = shares ? shares[i] : null;
    if (!contest) return { label, p: ours };
    if (!shares) return { label, p: known.get(label) || 0 };
    if (label === "eat") return { label, p: 0 };        // judged together with food, below
    if (label === "food") return { label, p: ((known.get("food") || 0) + ours + shares[EAT]) / 2 };
    if (!NEW_WORDS.has(label)) return { label, p: ((known.get(label) || 0) + ours) / 2 };
    return { label, p: Math.max(knownTop, standIn(label) ? 0 : other.p) >= rule.newWordOther ? 0 : ours * rule.both / rule.newWord };
  }).sort((a, b) => b.p - a.p);
  // Eat and food are nearly the same sign. Unless our reader is sure which one, say both.
  if (list[0].label === "food" && contest) {
    const food = shares ? shares[FOOD] : 0, eat = shares ? shares[EAT] : 0;
    if (eat >= rule.newWord) list[0].label = "eat";
    else if (food < rule.newWord) list[0].word = "eat or food";
  }
  const best = list[0], auto = best.p >= need;
  const name = (x) => ({ word: displayWord(x.label), ...x });
  const floor = contest ? rule.offer : rule.offerCounterOnly;
  const offers = [];
  if (!auto) {
    if (other.p >= floor && other.p >= best.p) offers.push(name(other));
    if (best.p >= floor) {
      offers.push(name(best));
      if (list[1].p >= best.p * 0.5) offers.push(name(list[1]));
    }
  }
  return { ...name(best), auto, need, offers };
}
