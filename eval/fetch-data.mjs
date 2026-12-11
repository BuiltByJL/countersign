// Downloads the test photos listed in eval/data/manifest.json into eval/data/letters/.
// The photos are not kept in git (21 MB). Source and license: eval/data/DATA-SOURCE.md.
//   node eval/fetch-data.mjs
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
const manifest = JSON.parse(await readFile(path.join(DATA, "manifest.json"), "utf8"));
let got = 0, had = 0;
for (const item of manifest) {
  const target = path.join(DATA, item.file);
  try { await access(target); had++; continue; } catch (e) { /* not there yet */ }
  const res = await fetch(item.source_url);
  if (!res.ok) { console.error("Stopped: " + item.source_url + " answered " + res.status); process.exit(1); }
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await res.arrayBuffer()));
  got++;
  await new Promise((r) => setTimeout(r, 400));   // one photo at a time, with a pause, to be polite to the host
}
console.log("Photos already here: " + had + ". Downloaded now: " + got + ".");
