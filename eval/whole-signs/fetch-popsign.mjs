// Downloads the fixed sample of PopSign ASL v2.1 test clips described in FROZEN.md.
// One file at a time with a short pause. Safe to re-run: files already complete are skipped.
// Run: node eval/whole-signs/fetch-popsign.mjs
import { mkdir, writeFile, readFile, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const out = path.join(root, "eval", "data", "popsign");
const BASE = "https://signdata.cc.gatech.edu/data/popsign_v2_1/game/test/";
const COUNTER = "hello bye please thankyou yes no fine bad not same where who why wait water drink food like finish sick milk pizza snack hot store now later tomorrow time look give open close have can".split(" ");
const PER_PERSON_COUNTER = 4, PER_PERSON_OTHER = 1, PAUSE_MS = 300;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return r; if (r.status === 404) throw new Error("404 " + url); }
    catch (e) { if (String(e.message).startsWith("404") || i === tries - 1) throw e; }
    await sleep(2000 * (i + 1));
  }
  throw new Error("failed " + url);
}

const labels = Object.keys(JSON.parse(await readFile(path.join(root, "models/whole-signs/sign_to_prediction_index_map.json"), "utf8"))).sort();
const folders = [...(await (await get(BASE)).text()).matchAll(/href="([^"./][^"]*)\/"/g)].map((m) => decodeURIComponent(m[1]));
const folderFor = (label) => folders.find((f) => f === label) || folders.find((f) => f.toLowerCase() === label.toLowerCase()) || null;

await mkdir(out, { recursive: true });
const manifest = { source: BASE, license: "CC BY 4.0 (PopSign ASL v2.1, Georgia Tech)", fetched: new Date().toISOString(), rule: { counter: COUNTER, perPersonCounter: PER_PERSON_COUNTER, perPersonOther: PER_PERSON_OTHER }, missingFolders: [], clips: [] };
let bytes = 0, done = 0;
for (const label of labels) {
  const folder = folderFor(label);
  if (!folder) { manifest.missingFolders.push(label); continue; }
  const html = await (await get(BASE + encodeURIComponent(folder) + "/")).text();
  const names = [...html.matchAll(/href="([^"]+\.mp4)\/?"/g)].map((m) => decodeURIComponent(m[1])).sort();
  const cap = COUNTER.includes(label) ? PER_PERSON_COUNTER : PER_PERSON_OTHER;
  const seen = new Map();
  for (const name of names) {
    const person = name.split("-")[0];
    const n = seen.get(person) || 0;
    if (n >= cap) continue;
    seen.set(person, n + 1);
    const dir = path.join(out, label); await mkdir(dir, { recursive: true });
    const file = path.join(dir, name);
    const url = BASE + encodeURIComponent(folder) + "/" + encodeURIComponent(name);
    let size = 0;
    try { size = (await stat(file)).size; } catch {}
    if (!size) {
      const r = await get(url);
      await pipeline(Readable.fromWeb(r.body), createWriteStream(file + ".part"));
      const { rename } = await import("node:fs/promises"); await rename(file + ".part", file);
      size = (await stat(file)).size; await sleep(PAUSE_MS);
    }
    bytes += size; done++;
    manifest.clips.push({ label, person, file: path.relative(out, file), bytes: size, order: n, counter: COUNTER.includes(label), all250: n === 0 });
  }
  manifest.totalBytes = bytes; manifest.totalClips = done;
  await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
  console.log(label, "clips so far", done, "GB", (bytes / 1e9).toFixed(2));
}
manifest.finished = new Date().toISOString();
await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log("DONE", done, "clips", (bytes / 1e9).toFixed(2), "GB", "missing folders:", manifest.missingFolders.join(",") || "none");
