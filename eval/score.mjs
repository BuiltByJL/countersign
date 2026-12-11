// Scores the sign readers on the test photos. Run after eval/eval.html has saved hand points.
// The method is frozen in eval/FROZEN.md. Two commands, in this order:
//   node eval/score.mjs tune    uses only the development photos to pick the fitted reader's settings
//   node eval/score.mjs test    fits on the development photos, scores the held-back test photos,
//                               and writes models/letters-knn.json. Every run is counted in eval/out/test-runs.json.
//
// Nothing here downloads or runs a neural network. The "fitted reader" is nearest-neighbor
// matching: it compares 63 numbers that describe a hand shape to saved, labeled hand shapes.

import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { featuresWorld, featuresFor } from "../src/signs/hand-shape.js";
import { classifyBuiltIn, RULE_LABELS } from "../src/signs/rules.js";
import { classifyKnn } from "../src/signs/knn.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "out");
const FOLDS = 5;
const KNN = { limit: 0.45, k: 5, minVotes: 3 };
const MOTION_LETTERS = ["J", "Z"];          // these letters are movements, so a still photo cannot show them
const RULE_LETTERS = RULE_LABELS.filter((l) => /^[A-Z]$/.test(l));

const toPoints = (rows) => rows.map(([x, y, z]) => ({ x, y, z }));
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

// Deterministic shuffle so the same photos land in the same fold on every run.
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function shuffled(list, seed) {
  const random = seeded(seed), out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function loadRows(dir = OUT) {
  const files = (await readdir(dir)).filter((f) => /^landmarks-\d+\.json$/.test(f))
    .sort((a, b) => parseInt(a.slice(10)) - parseInt(b.slice(10)));
  if (!files.length) throw new Error("No hand points found in eval/out/. Open eval/eval.html first.");
  const rows = [];
  for (const f of files) rows.push(...JSON.parse(await readFile(path.join(dir, f), "utf8")));
  return rows;
}

// Tally one reader. predict(row) -> label or null. Rows with no hand found count as "no answer".
export function tally(rows, predict, labels) {
  const per = {};
  for (const label of labels) per[label] = { photos: 0, right: 0, wrong: 0, none: 0, confusions: {} };
  for (const row of rows) {
    if (!per[row.label]) continue;
    const cell = per[row.label];
    cell.photos++;
    const guess = row.hand ? predict(row) : null;
    if (guess === null || guess === undefined) cell.none++;
    else if (guess === row.label) cell.right++;
    else { cell.wrong++; cell.confusions[guess] = (cell.confusions[guess] || 0) + 1; }
  }
  const total = { photos: 0, right: 0, wrong: 0, none: 0 };
  for (const cell of Object.values(per)) for (const key of Object.keys(total)) total[key] += cell[key];
  return {
    ...total,
    accuracy: pct(total.right, total.photos),                         // right answers out of all photos
    rightWhenAnswered: pct(total.right, total.right + total.wrong),   // right answers out of the times it answered
    answered: pct(total.right + total.wrong, total.photos),
    perLabel: per
  };
}

const feature = (row) => featuresWorld(toPoints(row.world || row.hand), row.side);

// Each photo is scored by a reader that never saw it. With signer ids, whole signers are held
// out together (stricter and more honest). Without them, photos are split into 5 groups per letter.
export function knnHeldOut(rows, labels, options = KNN) {
  const usable = rows.filter((r) => labels.includes(r.label));
  const withHand = usable.filter((r) => r.hand);
  const signers = [...new Set(withHand.map((r) => r.signer).filter((s) => s !== null && s !== undefined))];
  const bySigner = signers.length >= 3 && withHand.every((r) => r.signer !== null && r.signer !== undefined);
  const fold = new Map();
  if (bySigner) {
    shuffled(signers, 11).forEach((s, i) => withHand.filter((r) => r.signer === s).forEach((r) => fold.set(r.file, i % Math.min(FOLDS, signers.length))));
  } else {
    for (const label of labels) shuffled(withHand.filter((r) => r.label === label), 11).forEach((r, i) => fold.set(r.file, i % FOLDS));
  }
  const groups = bySigner ? Math.min(FOLDS, signers.length) : FOLDS;
  const guesses = new Map();
  for (let g = 0; g < groups; g++) {
    const train = withHand.filter((r) => fold.get(r.file) !== g).map((r) => ({ w: r.label, v: feature(r) }));
    for (const r of withHand.filter((r) => fold.get(r.file) === g)) {
      guesses.set(r.file, classifyKnn(feature(r), train, options)?.label ?? null);
    }
  }
  return { split: bySigner ? "whole signers held out (" + signers.length + " signers, " + groups + " groups)" : FOLDS + " groups per letter, same people may be in both sides",
    result: tally(usable, (r) => guesses.get(r.file) ?? null, labels) };
}

function table(result, labels) {
  const lines = ["| Letter | Photos | Right | Wrong | No answer | Most confused with |", "|---|---|---|---|---|---|"];
  for (const label of labels) {
    const c = result.perLabel[label];
    const top = Object.entries(c.confusions).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => k + " (" + v + ")").join(", ");
    lines.push("| " + [label, c.photos, c.right, c.wrong, c.none, top || ""].join(" | ") + " |");
  }
  return lines.join("\n");
}
function line(name, r) {
  return name + ": " + r.right + " of " + r.photos + " photos right = " + r.accuracy + "%. Answered " + r.answered +
    "% of photos; right " + r.rightWhenAnswered + "% of the times it answered.";
}


// ---- Frozen protocol (see eval/FROZEN.md) ----

export const SPLIT = { seed: 20261209, devShare: 0.6 };
// A photo's group is its source-photo name. Roboflow exports can hold several edited copies of one
// photo ("A0_jpg.rf.<hash>.jpg"); copies must stay on the same side of every split.
export const groupOf = (file) => path.basename(file).replace(/_(jpg|jpeg|png)\.rf\..*$/i, "").replace(/\.(jpg|jpeg|png)$/i, "");

// Per letter: shuffle the groups with a fixed seed, first 60% go to development, the rest to test.
export function splitDevTest(rows, { seed = SPLIT.seed, devShare = SPLIT.devShare } = {}) {
  const side = new Map();
  for (const label of [...new Set(rows.map((r) => r.label))].sort()) {
    const groups = shuffled([...new Set(rows.filter((r) => r.label === label).map((r) => groupOf(r.file)))].sort(), seed);
    const cut = Math.round(groups.length * devShare);
    groups.forEach((g, i) => side.set(label + "/" + g, i < cut ? "dev" : "test"));
  }
  const where = (r) => side.get(r.label + "/" + groupOf(r.file));
  return { dev: rows.filter((r) => where(r) === "dev"), test: rows.filter((r) => where(r) === "test") };
}

// The declared grid: 4 ways to describe the hand x 3 voting rules x 5 distance limits = 60 settings.
const NO_LIMIT = 1e9;
export const GRID = [];
for (const recipe of [{ kind: "world" }, { kind: "canonical", orientWeight: 0 }, { kind: "canonical", orientWeight: 0.5 }, { kind: "canonical", orientWeight: 1 }])
  for (const [k, minVotes] of [[1, 1], [3, 2], [5, 3]])
    for (const limit of [0.25, 0.35, 0.45, 0.6, NO_LIMIT]) GRID.push({ recipe, k, minVotes, limit });

const vector = (recipe, row) => featuresFor(recipe, toPoints(row.world || row.hand), row.side);
const settingName = (c) => (c.recipe.kind === "world" ? "world" : "canonical+" + c.recipe.orientWeight) + " k=" + c.k + " votes=" + c.minVotes + " limit=" + (c.limit === NO_LIMIT ? "none" : c.limit);

// Score one setting on the development photos only: 5 groups per letter, whole source photos held out together.
export function crossValidate(dev, labels, setting, folds = FOLDS) {
  const usable = dev.filter((r) => labels.includes(r.label)), withHand = usable.filter((r) => r.hand);
  const fold = new Map();
  for (const label of labels) {
    const groups = shuffled([...new Set(withHand.filter((r) => r.label === label).map((r) => groupOf(r.file)))].sort(), 11);
    groups.forEach((g, i) => fold.set(label + "/" + g, i % folds));
  }
  const f = (r) => fold.get(r.label + "/" + groupOf(r.file));
  const vecs = new Map(withHand.map((r) => [r.file, vector(setting.recipe, r)]));
  const guesses = new Map();
  for (let g = 0; g < folds; g++) {
    const train = withHand.filter((r) => f(r) !== g).map((r) => ({ w: r.label, v: vecs.get(r.file) }));
    for (const r of withHand.filter((r) => f(r) === g)) guesses.set(r.file, classifyKnn(vecs.get(r.file), train, setting)?.label ?? null);
  }
  return tally(usable, (r) => guesses.get(r.file) ?? null, labels);
}

// The frozen selection rule: most (right minus wrong); ties go to more right, then to the earlier grid row.
export function pickBest(results) {
  let best = 0;
  results.forEach((r, i) => {
    const a = r.right - r.wrong, b = results[best].right - results[best].wrong;
    if (a > b || (a === b && r.right > results[best].right)) best = i;
  });
  return best;
}

function fitAndScore(dev, test, labels, setting) {
  const train = dev.filter((r) => r.hand && labels.includes(r.label)).map((r) => ({ w: r.label, v: vector(setting.recipe, r) }));
  return { train, result: tally(test, (r) => classifyKnn(vector(setting.recipe, r), train, setting)?.label ?? null, labels) };
}

async function load() {
  const rows = await loadRows();
  let summary = null;
  try { summary = JSON.parse(await readFile(path.join(OUT, "run-summary.json"), "utf8")); } catch (e) { /* optional */ }
  const still = [...new Set(rows.map((r) => r.label))].sort().filter((l) => !MOTION_LETTERS.includes(l));
  const { dev, test } = splitDevTest(rows.filter((r) => still.includes(r.label)));
  return { rows, summary, still, ruleLabels: still.filter((l) => RULE_LETTERS.includes(l)), dev, test };
}

async function tune() {
  const { still, dev, test } = await load();
  const results = GRID.map((setting) => crossValidate(dev, still, setting));
  const best = pickBest(results);
  const rowsOut = GRID.map((s, i) => ({ setting: settingName(s), right: results[i].right, wrong: results[i].wrong, none: results[i].none, score: results[i].right - results[i].wrong }));
  await writeFile(path.join(OUT, "tune.json"), JSON.stringify({ when: new Date().toISOString(), devPhotos: dev.length, testPhotosNotTouched: test.length, chosenIndex: best, chosen: GRID[best], chosenName: settingName(GRID[best]), grid: rowsOut }, null, 1));
  console.log("Development photos: " + dev.length + " (test photos held back, not read: " + test.length + ").");
  console.log("| Setting | Right | Wrong | No answer | Right minus wrong |\n|---|---|---|---|---|");
  for (const r of rowsOut) console.log("| " + [r.setting, r.right, r.wrong, r.none, r.score].join(" | ") + " |");
  console.log("\nChosen by the frozen rule: " + settingName(GRID[best]) + " (" + line("development, held-out groups", results[best]) + ")");
}

async function test() {
  const { rows, summary, still, ruleLabels, dev, test } = await load();
  const tuned = JSON.parse(await readFile(path.join(OUT, "tune.json"), "utf8"));
  const setting = GRID[tuned.chosenIndex];
  let runs = [];
  try { runs = JSON.parse(await readFile(path.join(OUT, "test-runs.json"), "utf8")); } catch (e) { /* first run */ }
  runs.push({ when: new Date().toISOString(), setting: settingName(setting) });
  await writeFile(path.join(OUT, "test-runs.json"), JSON.stringify(runs, null, 1));

  const rulePredict = (r) => classifyBuiltIn(toPoints(r.world || r.hand));
  const onRules = (list) => list.filter((r) => ruleLabels.includes(r.label));
  // Trivial baseline: always answer the letter with the most development photos.
  const counts = {}; for (const r of dev) counts[r.label] = (counts[r.label] || 0) + 1;
  const common = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  const alwaysCommon = { photos: test.length, right: test.filter((r) => r.label === common).length };
  const fitted = fitAndScore(dev, test, still, setting);
  const subset = (result, labels) => {
    const t = { photos: 0, right: 0, wrong: 0, none: 0 };
    for (const l of labels) for (const k of Object.keys(t)) t[k] += result.perLabel[l][k];
    return { ...t, accuracy: pct(t.right, t.photos), answered: pct(t.right + t.wrong, t.photos), rightWhenAnswered: pct(t.right, t.right + t.wrong) };
  };
  const found = (list) => list.filter((r) => r.hand).length;
  const scores = {
    when: new Date().toISOString(), testRunNumber: runs.length, split: SPLIT, setting: settingName(setting),
    photos: { all: rows.length, still: dev.length + test.length, dev: dev.length, test: test.length },
    handFound: { all: found(rows), allPct: pct(found(rows), rows.length), test: found(test), testPct: pct(found(test), test.length) },
    tracker: summary, labels: { still, rules: ruleLabels },
    baselineAlwaysMostCommon: { letter: common, ...alwaysCommon, accuracy: pct(alwaysCommon.right, alwaysCommon.photos) },
    rulesOnTheirLetters: tally(onRules(test), rulePredict, ruleLabels), rulesOnAllStill: tally(test, rulePredict, still),
    fittedOnAllStill: fitted.result, fittedOnRulesLetters: subset(fitted.result, ruleLabels), savedShapes: fitted.train.length
  };
  const sample = test.filter((r) => r.hand);
  const time = (fn) => { const t0 = performance.now(); for (let i = 0; i < 5; i++) for (const r of sample) fn(r); return (performance.now() - t0) / (5 * sample.length); };
  scores.readerMs = { rules: time(rulePredict), fitted: time((r) => classifyKnn(vector(setting.recipe, r), fitted.train, setting)) };
  await writeFile(path.join(OUT, "scores.json"), JSON.stringify(scores, null, 1));

  console.log("Test run number " + runs.length + " (every run is counted). Setting: " + settingName(setting));
  console.log("Photos: " + rows.length + " total; " + dev.length + " development, " + test.length + " test (24 still letters). Hand found in " + scores.handFound.all + " of all (" + scores.handFound.allPct + "%), " + scores.handFound.test + " of test (" + scores.handFound.testPct + "%).");
  if (summary) console.log("Tracker time per photo: median " + summary.msMedian + " ms, 90th percentile " + summary.msP90 + " ms (" + summary.delegate + ").");
  console.log("\nBaseline, always answer \"" + common + "\": " + alwaysCommon.right + " of " + alwaysCommon.photos + " = " + scores.baselineAlwaysMostCommon.accuracy + "%.");
  console.log(line("Built-in rules, on the " + ruleLabels.length + " letters they know", scores.rulesOnTheirLetters));
  console.log(line("Built-in rules, on all " + still.length + " still letters", scores.rulesOnAllStill));
  console.log(line("Fitted reader, on the same " + ruleLabels.length + " letters", scores.fittedOnRulesLetters));
  console.log(line("Fitted reader, on all " + still.length + " still letters", fitted.result));
  console.log("\nBuilt-in rules, per letter (test photos)\n" + table(scores.rulesOnAllStill, still));
  console.log("\nFitted reader, per letter (test photos)\n" + table(fitted.result, still));
  console.log("\nReader time per frame (Node on this computer): rules " + scores.readerMs.rules.toFixed(4) + " ms, fitted " + scores.readerMs.fitted.toFixed(4) + " ms with " + fitted.train.length + " saved shapes.");

  const model = {
    about: "CounterSign fitted letter reader. Nearest-neighbor matching on MediaPipe hand points. Fit on the development photos only; see eval/RESULTS.md.",
    made: new Date().toISOString().slice(0, 10), labels: still, recipe: setting.recipe, limit: setting.limit, k: setting.k, minVotes: setting.minVotes,
    samples: fitted.train.map((s) => ({ w: s.w, v: s.v.map((n) => Math.round(n * 1000) / 1000) }))
  };
  await mkdir(path.join(HERE, "..", "models"), { recursive: true });
  await writeFile(path.join(HERE, "..", "models", "letters-knn.json"), JSON.stringify(model));
  console.log("\nWrote models/letters-knn.json with " + model.samples.length + " saved shapes.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = { tune, test }[process.argv[2]];
  if (!command) { console.error("Use: node eval/score.mjs tune   then   node eval/score.mjs test"); process.exit(1); }
  command().catch((e) => { console.error(e.message); process.exit(1); });
}
