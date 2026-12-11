// Small local server for the whole-sign test only (see FROZEN.md). Not part of the app.
// Serves the project files, turns one test clip into plain frames with ffmpeg, saves results.
// Run: node eval/whole-signs/serve.mjs [port]     (listens on 127.0.0.1 only)
import http from "node:http";
import { spawn, execFile } from "node:child_process";
import { readFile, writeFile, readdir, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveStatic } from "../../server/server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dataDir = path.join(root, "eval", "data", "popsign");
const outDir = path.join(root, "eval", "out");
const port = Number(process.argv[2]) || 8814;
const LONG_SIDE = 640, MAX_FRAMES = 384;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".tflite": "application/octet-stream" };

const manifest = async () => JSON.parse(await readFile(path.join(dataDir, "manifest.json"), "utf8"));
const probe = (file) => new Promise((ok, bad) => execFile("ffprobe", ["-v", "error", "-select_streams", "v:0",
  "-show_entries", "stream=width,height,r_frame_rate:stream_side_data=rotation:stream_tags=rotate", "-of", "json", file],
  (e, out) => { if (e) return bad(e); const s = JSON.parse(out).streams[0];
    const rot = Math.abs(Number((s.side_data_list || []).map((d) => d.rotation).find((r) => r !== undefined) ?? (s.tags && s.tags.rotate) ?? 0));
    const [a, b] = s.r_frame_rate.split("/").map(Number);
    const turned = rot === 90 || rot === 270;
    ok({ w: turned ? s.height : s.width, h: turned ? s.width : s.height, fps: a / (b || 1) }); }));
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

async function frames(i, res) {
  const m = await manifest();
  const clip = m.clips[i];
  if (!clip) { res.writeHead(404); return res.end("no such clip"); }
  const file = path.join(dataDir, clip.file);
  const p = await probe(file);
  const k = LONG_SIDE / Math.max(p.w, p.h);
  const w = even(p.w * k), h = even(p.h * k);
  const ff = spawn("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${w}:${h}`, "-frames:v", String(MAX_FRAMES), "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
  const chunks = []; let err = "";
  ff.stdout.on("data", (c) => chunks.push(c)); ff.stderr.on("data", (c) => (err += c));
  ff.on("close", (code) => {
    const body = Buffer.concat(chunks);
    if (code !== 0 || !body.length) { res.writeHead(500); return res.end("ffmpeg failed: " + err.slice(0, 300)); }
    res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": body.length, "X-Width": w, "X-Height": h, "X-Fps": p.fps,
      "X-Label": clip.label, "X-File": encodeURIComponent(clip.file) });
    res.end(body);
  });
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/frames") return await frames(Number(url.searchParams.get("i")), res);
    if (url.pathname === "/state") {
      const m = await manifest().catch(() => ({ clips: [] }));
      const done = (await readdir(outDir).catch(() => [])).map((f) => /^ws-(\d+)\.json$/.exec(f)).filter(Boolean).map((x) => Number(x[1]));
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ clips: m.clips.length, finished: Boolean(m.finished), done }));
    }
    if (url.pathname === "/save" && req.method === "POST") {
      let body = ""; for await (const c of req) body += c;
      const j = JSON.parse(body);
      if (!/^ws[a-z0-9-]{1,40}$/.test(j.name)) { res.writeHead(400); return res.end("bad name"); }
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, j.name + ".json"), JSON.stringify(j.data));
      res.writeHead(200); return res.end("ok");
    }
    const file = resolveStatic(root, url.pathname);
    if (!file || !(await stat(file).catch(() => null))?.isFile()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500); res.end(String(e && e.message)); }
}).listen(port, "127.0.0.1", () => console.log("whole-sign test server on http://127.0.0.1:" + port));
