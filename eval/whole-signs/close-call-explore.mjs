// EXPLORATORY, not part of the frozen test. Re-reads the saved per-clip scores (eval/out/ws-*.json,
// no reader is run again) and asks: what would the close-call rule (pickSuggestions, added Dec 11,
// rule logged in eval/DEVIATIONS.md before this was run) have shown? The frozen numbers do not change.
// Run: node eval/whole-signs/close-call-explore.mjs
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { labelsFromMap, pickSuggestions, SUGGEST_THRESHOLD, CLOSE_CALL_RATIO } from "../../src/signs/whole-signs.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = path.join(root, "eval", "out");
const manifest = JSON.parse(await readFile(path.join(root, "eval/data/popsign/manifest.json"), "utf8"));
const labels = labelsFromMap(JSON.parse(await readFile(path.join(root, "models/whole-signs/sign_to_prediction_index_map.json"), "utf8")));
const rows = new Map();
for (const f of await readdir(out)) if (/^ws-\d+\.json$/.test(f)) { const r = JSON.parse(await readFile(path.join(out, f), "utf8")); if (r.file) rows.set(r.file, r); }

const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "n/a");
function look(name, clips) {
  let n = 0, sure = 0, sureRight = 0, close = 0, closeHas = 0, closeFirst = 0, none = 0;
  const pairs = new Map();
  for (const c of clips) {
    const r = rows.get(c.file);
    // score.mjs counts a clip with no hand as run (a miss); stop rather than quietly use a different set
    if (!r || r.error || !r.scores || !r.withHand) throw new Error("Clip not run cleanly, so the counts would not match score.mjs: " + c.file);
    n++;
    const picks = pickSuggestions(Float32Array.from(r.scores), labels);
    if (!picks.length) { none++; continue; }
    const words = picks.map((p) => p.label);
    if (picks.closeCall) {
      close++; if (words.includes(c.label)) closeHas++; if (words[0] === c.label) closeFirst++;
      const k = words.join(" / "); pairs.set(k, (pairs.get(k) || 0) + 1);
    } else { sure++; if (words[0] === c.label) sureRight++; }
  }
  return { set: name, clipsWithHand: n, sureShown: sure, sureFirstRight: pct(sureRight, sure),
    closeCalls: close, closeCallsPct: pct(close, n), closeCallHasRightWord: `${closeHas}/${close} (${pct(closeHas, close)})`,
    closeCallRightWordListedFirst: `${closeFirst}/${close}`, nothingShown: none, nothingShownPct: pct(none, n),
    commonPairs: [...pairs].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} x${v}`) };
}
console.log(JSON.stringify({ note: "EXPLORATORY: rule set before looking; not the headline; frozen results unchanged.",
  threshold: SUGGEST_THRESHOLD, closeCallRatio: CLOSE_CALL_RATIO,
  counter: look("Counter set", manifest.clips.filter((c) => c.counter)),
  all250: look("All-250 set (1 clip per person per sign)", manifest.clips.filter((c) => c.all250)) }, null, 1));
