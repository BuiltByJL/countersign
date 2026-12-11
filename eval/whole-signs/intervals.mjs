// Write-up numbers for the whole-sign test. Written Dec 11, 2026, BEFORE the one scoring run, and
// tested only on made-up results (tests/whole-sign-intervals.test.mjs). Fixed with RESULTS-TEMPLATE.md.
// Reads only the score.mjs output (eval/out/whole-sign-results.json) and the clip list (labels only).
// Never reads ws-*.json, never re-runs the reader, never changes the results file.
// Usage, after the one scoring run: node eval/whole-signs/intervals.mjs
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const MIN_CLIPS = 5;          // a sign or person needs at least 5 clips before a percentage is shown
export const BOOT_ROUNDS = 10000, BOOT_SEED = 20261211;
const Z = 1.96;

// Wilson 95% range for k right out of n. Treats every clip as independent (they are not: see personRange).
export function wilson(k, n) {
  if (!n) return [NaN, NaN];
  const p = k / n, d = 1 + Z * Z / n, c = p + Z * Z / (2 * n), m = Z * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

function seeded(seed) {             // mulberry32: same numbers on every run
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 95% range that respects people: draw the same number of people again with replacement, many
// times, and take the middle 95% of the overall top-1 share. Clips from one person move together.
export function personRange(set, key = "top1") {
  const ps = set.people, rand = seeded(BOOT_SEED), vals = [];
  for (let r = 0; r < BOOT_ROUNDS; r++) {
    let k = 0, n = 0;
    for (let j = 0; j < ps.length; j++) { const p = ps[Math.floor(rand() * ps.length)]; k += p[key]; n += p.n; }
    vals.push(n ? k / n : 0);
  }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(0.025 * BOOT_ROUNDS)], vals[Math.ceil(0.975 * BOOT_ROUNDS) - 1]];
}

export function personSummary(set, key = "top1") {
  const shares = set.people.map((p) => p[key] / p.n);
  const round = (x) => Math.round(x * 1e6) / 1e6;
  return { people: shares.length, equalWeightPct: round(shares.reduce((s, x) => s + x, 0) / shares.length),
    minPct: round(Math.min(...shares)), maxPct: round(Math.max(...shares)) };
}

// The pre-written rule (RESULTS-TEMPLATE.md, Part 7), on the counter set's top-1.
// Every number is compared as the write-up shows it (percent, one decimal), so the words and the
// numbers on the page always agree (code review, Dec 11, before scoring).
export function verdict(set) {
  const shown = (x) => Number((100 * x).toFixed(1));
  const top1 = shown(set.top1 / set.ran), lo = shown(personRange(set)[0]), base = parseFloat(set.baselinePct);
  const lowestPerson = shown(personSummary(set).minPct);
  if (top1 < 30 || lo <= base) return "WEAK";
  if (top1 >= 70 && lo >= 60 && lowestPerson >= 50) return "STRONG";
  return "MIDDLING";
}

// Share of clips you would get right by always answering the k most common signs.
// The same baseline from score.mjs's output: always guessing the k most common signs, of the clips run
// (the template's definition; topKBaseline below uses the clip list, so it counts clips planned).
export function ranBaseline(s, k) {
  const top = s.allSigns.map((x) => x.n).sort((a, b) => b - a).slice(0, k).reduce((a, b) => a + b, 0);
  return s.ran ? top / s.ran : 0;
}
export function topKBaseline(clips, k) {
  const counts = new Map(); for (const c of clips) counts.set(c.label, (counts.get(c.label) || 0) + 1);
  const top = [...counts.values()].sort((a, b) => b - a).slice(0, k).reduce((s, x) => s + x, 0);
  return Math.round((top / clips.length) * 1e6) / 1e6;
}

const f = (x) => (100 * x).toFixed(1) + "%";
const range = ([lo, hi]) => `${f(lo)} to ${f(hi)}`;

// pathToFileURL, not "file://" + path: the folder name has spaces, which a URL writes as %20.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // A path argument is only for the made-up dry run; the real run uses the default.
  const r = JSON.parse(await readFile(process.argv[2] || new URL("../out/whole-sign-results.json", import.meta.url), "utf8"));
  const man = JSON.parse(await readFile(new URL("../data/popsign/manifest.json", import.meta.url), "utf8"));
  const counterWords = new Set(man.rule.counter);
  for (const [key, P, pick] of [["counter", "C", (c) => c.counter], ["all250", "A", (c) => c.all250]]) {
    const s = r[key], clips = man.clips.filter(pick);
    console.log(`\n== ${s.set} ==  ran ${s.ran} of ${s.planned}; failed ${s.failed}; not run ${s.notRun}; no hand ${s.noHand}`);
    console.log(`[${P}_TOP1_LO] to [${P}_TOP1_HI] (Wilson, clips as independent): ${range(wilson(s.top1, s.ran))}`);
    console.log(`[${P}_TOP3_LO] to [${P}_TOP3_HI] (Wilson): ${range(wilson(s.top3, s.ran))}`);
    console.log(`[${P}_TOP1_PLO] to [${P}_TOP1_PHI] (person-level, ${BOOT_ROUNDS} draws, seed ${BOOT_SEED}): ${range(personRange(s))}`);
    console.log(`[${P}_TOP3_PLO] to [${P}_TOP3_PHI] (person-level): ${range(personRange(s, "top3"))}`);
    const ps = personSummary(s), ps3 = personSummary(s, "top3");
    console.log(`[${P}_PEOPLE] ${ps.people}; [${P}_PERSON_EQUAL_PCT] ${f(ps.equalWeightPct)}; [${P}_PERSON_MIN_PCT] ${f(ps.minPct)}; [${P}_PERSON_MAX_PCT] ${f(ps.maxPct)}; top-3 per person ${f(ps3.minPct)} to ${f(ps3.maxPct)}`);
    console.log(`[${P}_BASE3_PCT] always the 3 most common signs: ${f(ranBaseline(s, 3))} (of the clips run, like score.mjs's 1-sign baseline; of the clips planned: ${f(topKBaseline(clips, 3))})`);
    console.log(`per person (>= ${MIN_CLIPS} clips), top-1 and top-3:`);
    for (const p of s.people) if (p.n >= MIN_CLIPS) console.log(`  ${p.person}: ${p.top1}/${p.n} = ${f(p.top1 / p.n)} (${range(wilson(p.top1, p.n))}); top-3 ${f(p.top3 / p.n)}`);
    const signs = s.allSigns.filter((x) => x.n >= MIN_CLIPS);
    console.log(`signs with >= ${MIN_CLIPS} clips: ${signs.length} of ${s.signs}; signs right 0 times: ${s.signsAt0}`);
    if (key === "all250") console.log(`[A_WORST10_MIN5] the 10 worst all-250 signs with >= ${MIN_CLIPS} clips:`);
    for (const x of key === "counter" ? signs : signs.slice(0, 10)) console.log(`  ${x.sign}: ${x.top1}/${x.n} = ${f(x.top1 / x.n)}; top-3 ${f(x.top3 / x.n)}`);
    if (key === "all250") {
      const part = (inCounter) => s.allSigns.filter((x) => counterWords.has(x.sign) === inCounter).reduce((a, x) => ({ k: a.k + x.top1, n: a.n + x.n }), { k: 0, n: 0 });
      const cw = part(true), ow = part(false);
      console.log(`[A_COUNTER_SUB_PCT] the 35 counter words inside all-250: ${cw.k}/${cw.n} = ${f(cw.k / cw.n)}; [A_OTHER_SUB_PCT] the other signs: ${ow.k}/${ow.n} = ${f(ow.k / ow.n)}`);
    }
  }
  console.log(`\n[RULE] counter set, pre-written rule (Part 7): ${verdict(r.counter)}`);
  console.log("Not computed: a range for 'top guess right, when shown' (score.mjs saves only a rounded percentage, not the count).");
}
