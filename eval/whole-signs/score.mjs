// Scores the whole-sign test from the saved per-clip results. Method: FROZEN.md.
// Run: node eval/whole-signs/score.mjs
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { labelsFromMap, toProbabilities, SUGGEST_THRESHOLD } from "../../src/signs/whole-signs.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = path.join(root, "eval", "out");
const manifest = JSON.parse(await readFile(path.join(root, "eval/data/popsign/manifest.json"), "utf8"));
const labels = labelsFromMap(JSON.parse(await readFile(path.join(root, "models/whole-signs/sign_to_prediction_index_map.json"), "utf8")));
const rows = new Map();
for (const f of await readdir(out)) if (/^ws-\d+\.json$/.test(f)) { const r = JSON.parse(await readFile(path.join(out, f), "utf8")); if (r.file) rows.set(r.file, r); }

const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "n/a");
function judge(clip) {
  const r = rows.get(clip.file);
  if (!r) return { state: "not run" };
  if (r.error || !r.scores) return { state: "failed", top1: false, top3: false, shown: false };
  const p = Array.from(toProbabilities(Float32Array.from(r.scores)));
  const order = p.map((v, i) => i).sort((a, b) => p[b] - p[a]);
  const want = labels.indexOf(clip.label);
  const noHand = !r.withHand;                                   // FROZEN.md: no hand ever found = miss
  const top1 = !noHand && order[0] === want, top3 = !noHand && order.slice(0, 3).includes(want);
  return { state: noHand ? "no hand" : "ok", top1, top3, shown: !noHand && p[order[0]] >= SUGGEST_THRESHOLD, guess: labels[order[0]], ms: r.ms, frames: r.frames,
    faceShare: r.frames ? r.withFace / r.frames : 0, handShare: r.frames ? r.withHand / r.frames : 0 };
}
function summarize(name, clips) {
  const j = clips.map((c) => ({ c, j: judge(c) }));
  const ran = j.filter((x) => x.j.state !== "not run");
  const n = ran.length, t1 = ran.filter((x) => x.j.top1).length, t3 = ran.filter((x) => x.j.top3).length;
  const shown = ran.filter((x) => x.j.shown), shownRight = shown.filter((x) => x.j.top1).length;
  const by = (key) => { const m = new Map(); for (const x of ran) { const k = key(x.c); const e = m.get(k) || { n: 0, top1: 0, top3: 0 }; e.n++; e.top1 += x.j.top1 ? 1 : 0; e.top3 += x.j.top3 ? 1 : 0; m.set(k, e); } return m; };
  const signs = [...by((c) => c.label)].map(([k, e]) => ({ sign: k, ...e })).sort((a, b) => a.top1 / a.n - b.top1 / b.n || a.sign.localeCompare(b.sign));
  const people = [...by((c) => c.person)].map(([k, e]) => ({ person: k, ...e })).sort((a, b) => a.top1 / a.n - b.top1 / b.n);
  const counts = new Map(); for (const x of ran) counts.set(x.c.label, (counts.get(x.c.label) || 0) + 1);
  const baseline = Math.max(0, ...counts.values());
  const wrong = new Map(); for (const x of ran) if (x.j.state === "ok" && !x.j.top1) { const k = x.c.label + " -> " + x.j.guess; wrong.set(k, (wrong.get(k) || 0) + 1); }
  const res = { set: name, planned: clips.length, ran: n, notRun: clips.length - n, failed: ran.filter((x) => x.j.state === "failed").length, noHand: ran.filter((x) => x.j.state === "no hand").length,
    top1: t1, top3: t3, top1Pct: pct(t1, n), top3Pct: pct(t3, n), baselinePct: pct(baseline, n), shown: shown.length, shownPct: pct(shown.length, n), shownRightPct: pct(shownRight, shown.length),
    signs: signs.length, people, worstSigns: signs.slice(0, 10), signsAt0: signs.filter((s) => s.top1 === 0).length,
    topMixups: [...wrong].sort((a, b) => b[1] - a[1]).slice(0, 10), allSigns: signs,
    avgSecPerClip: n ? +(ran.reduce((s, x) => s + (x.j.ms || 0), 0) / n / 1000).toFixed(1) : null,
    avgFaceShare: n ? +(ran.reduce((s, x) => s + (x.j.faceShare || 0), 0) / n).toFixed(3) : null, avgHandShare: n ? +(ran.reduce((s, x) => s + (x.j.handShare || 0), 0) / n).toFixed(3) : null };
  console.log(`\n== ${name} ==\nclips planned ${res.planned}, run ${res.ran}, failed ${res.failed}, no hand found ${res.noHand}`);
  console.log(`top-1 ${t1}/${n} = ${res.top1Pct}   top-3 ${t3}/${n} = ${res.top3Pct}   always-one-sign baseline ${res.baselinePct}`);
  console.log(`app would show a suggestion (>= ${SUGGEST_THRESHOLD}) on ${shown.length}/${n} = ${res.shownPct}; its top word right ${res.shownRightPct} of those`);
  console.log("per person:", people.map((p) => `${p.person} ${p.top1}/${p.n}`).join(", "));
  console.log("worst signs:", res.worstSigns.map((s) => `${s.sign} ${s.top1}/${s.n}`).join(", "));
  console.log("top mix-ups:", res.topMixups.map(([k, v]) => `${k} x${v}`).join(", "));
  console.log(`seconds per clip ${res.avgSecPerClip}; share of frames with a face ${res.avgFaceShare}, with a hand ${res.avgHandShare}`);
  return res;
}
const results = { scoredAt: new Date().toISOString(), counter: summarize("Counter set (35 words, up to 4 clips per person)", manifest.clips.filter((c) => c.counter)),
  all250: summarize("All-250 set (1 clip per person per sign)", manifest.clips.filter((c) => c.all250)) };
await writeFile(path.join(out, "whole-sign-results.json"), JSON.stringify(results, null, 1));
