// EXPLORATORY, not the headline result. Run after the frozen test, with the frozen setting, no tuning.
// Question: does the score hold if the reader learns from one stretch of each letter's photos and is
// tested on a different stretch? Photo numbers likely follow who sent them in, so this is a rough
// stand-in for "tested on different people". (Signer names do not exist in the data.)
//   node eval/exploratory-block-split.mjs
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRows, tally, groupOf, GRID } from "./score.mjs";
import { featuresFor } from "../src/signs/hand-shape.js";
import { classifyKnn } from "../src/signs/knn.js";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
const setting = GRID[JSON.parse(await readFile(path.join(OUT, "tune.json"), "utf8")).chosenIndex];
const rows = (await loadRows()).filter((r) => !["J", "Z"].includes(r.label));
const labels = [...new Set(rows.map((r) => r.label))].sort();
const number = (r) => parseInt(groupOf(r.file).replace(/^[A-Z]/, ""), 10);
const vec = (r) => featuresFor(setting.recipe, (r.world || r.hand).map(([x, y, z]) => ({ x, y, z })), r.side);

for (const [name, learnFirst] of [["learn from the first 60% by photo number, test on the last 40%", true], ["learn from the last 60%, test on the first 40%", false]]) {
  const learn = [], held = [];
  for (const label of labels) {
    const list = rows.filter((r) => r.label === label).sort((a, b) => number(a) - number(b));
    const cut = Math.round(list.length * (learnFirst ? 0.6 : 0.4));
    (learnFirst ? learn : held).push(...list.slice(0, cut));
    (learnFirst ? held : learn).push(...list.slice(cut));
  }
  const saved = learn.filter((r) => r.hand).map((r) => ({ w: r.label, v: vec(r) }));
  const t = tally(held, (r) => classifyKnn(vec(r), saved, setting)?.label ?? null, labels);
  console.log(name + ": " + t.right + " of " + t.photos + " right = " + t.accuracy + "% (answered " + t.answered + "%, right when answered " + t.rightWhenAnswered + "%).");
}
