// Countersign back end. Zero dependencies: Node built-ins only.
//
// What it does:
//   - serves the app's files
//   - GET  /api/health      says the server is up and whether a model is set up
//   - POST /api/recognize   sends one camera frame to a vision model on another machine
//                           (off unless COUNTERSIGN_MODEL_URL is set in the environment)
//   - POST /api/dev/save-eval   (only with --dev) saves measurement output under eval/out/
//
// The app works without this server (for example on GitHub Pages). The server is optional.
// No key or address is ever read from a file. Model settings come from environment variables.

import http from "node:http";
import { realpathSync } from "node:fs";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const VERSION = "0.2.0";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_BODY = 2 * 1024 * 1024;

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm", ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".onnx": "application/octet-stream",    // our own counter-word file
  ".tflite": "application/octet-stream"   // whole-sign file; there is no registered type for it
};

function send(res, status, body, headers = {}) {
  const json = typeof body !== "string" && !Buffer.isBuffer(body);
  const data = json ? JSON.stringify(body) : body;
  res.writeHead(status, {
    "Content-Type": json ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers
  });
  res.end(data);
}

class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, done = false;
    req.on("data", (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        reject(new HttpError(413, "too_large", "The request is bigger than 2 MB."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => { if (!done) resolve(Buffer.concat(chunks)); });
    req.on("error", (e) => { if (!done) reject(e); });
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  try {
    const value = JSON.parse(raw.toString("utf8"));
    if (value === null || typeof value !== "object") throw new Error("not an object");
    return value;
  } catch (e) {
    throw new HttpError(400, "bad_json", "The request body must be a JSON object.");
  }
}

const PUBLIC_FILES = new Set([
  "index.html", "sw.js", "logo.svg", "logo-wordmark.svg", "manifest.webmanifest", "demo.gif"
]);
const SCREENSHOT_RE = /^screenshot[a-z0-9-]*\.png$/i;
const PUBLIC_DIRS = new Set(["src", "models"]);

function isAllowedStatic(parts, dev = false) {
  if (!parts.length) return false;
  if (parts.some((p) => p.startsWith(".") || p === "node_modules" || p.includes("\\"))) return false;
  if (parts.length === 1) return PUBLIC_FILES.has(parts[0]) || SCREENSHOT_RE.test(parts[0]);
  return PUBLIC_DIRS.has(parts[0]) || (dev && parts[0] === "eval");
}

function checkApiPost(req) {
  const fetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new HttpError(403, "cross_origin", "Cross-origin API requests are not allowed.");
  }
  const origin = req.headers.origin;
  if (origin !== undefined) {
    const host = String(req.headers.host || "").trim();
    if (!host || /[\s/?#@]/.test(host)) {
      throw new HttpError(403, "cross_origin", "Cross-origin API requests are not allowed.");
    }
    let originUrl, hostUrl;
    try {
      originUrl = new URL(origin);
      hostUrl = new URL(originUrl.protocol + "//" + host);
    } catch (e) {
      throw new HttpError(403, "cross_origin", "Cross-origin API requests are not allowed.");
    }
    if ((originUrl.protocol !== "http:" && originUrl.protocol !== "https:") ||
        originUrl.origin !== hostUrl.origin) {
      throw new HttpError(403, "cross_origin", "Cross-origin API requests are not allowed.");
    }
  }
  const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new HttpError(415, "unsupported_media_type", "Send Content-Type: application/json.");
  }
}

// Map a URL path to a public file inside root. Returns null for anything that should not be served.
export function resolveStatic(root, urlPath, { dev = false } = {}) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch (e) { return null; }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  if (decoded.endsWith("/")) decoded += "index.html";
  const parts = decoded.split("/").filter(Boolean);
  if (!isAllowedStatic(parts, dev)) return null;
  const base = path.resolve(root);
  const file = path.resolve(base, parts.join(path.sep));
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  let realBase, realFile;
  try {
    realBase = realpathSync(base);
    realFile = realpathSync(file);
  } catch (e) {
    return null;
  }
  if (!realFile.startsWith(realBase + path.sep)) return null;
  const realParts = path.relative(realBase, realFile).split(path.sep).filter(Boolean);
  if (!isAllowedStatic(realParts, dev)) return null;
  return realFile;
}

const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PROMPTS = {
  letter: "The photo shows one hand making a letter of the American Sign Language manual alphabet. " +
    "Answer with the single capital letter only. If you cannot tell, answer with a question mark.",
  sign: "The photo shows a person making one American Sign Language sign. " +
    "Answer with the English word for the sign only, in lowercase. If you cannot tell, answer with a question mark."
};

// Turn the model's free text into a label, or null when it is not a usable answer.
export function parseLabel(text, hint) {
  const clean = String(text ?? "").trim().replace(/^["'`*\s]+|["'`*.\s]+$/g, "");
  if (!clean || clean.includes("?")) return null;
  if (hint === "letter") return /^[A-Za-z]$/.test(clean) ? clean.toUpperCase() : null;
  return clean.length <= 30 && /^[A-Za-z][A-Za-z ']*$/.test(clean) ? clean.toLowerCase() : null;
}

export function modelConfig(env = process.env) {
  const url = env.COUNTERSIGN_MODEL_URL || "";
  return { configured: Boolean(url), url, name: url ? (env.COUNTERSIGN_MODEL_NAME || "model") : null,
    key: env.COUNTERSIGN_MODEL_KEY || "" };
}

async function recognize(body, model, fetchImpl) {
  const hint = body.hint === "sign" ? "sign" : "letter";
  if (typeof body.image !== "string" || !IMAGE_RE.test(body.image)) {
    throw new HttpError(400, "bad_image", "Send \"image\" as a JPEG, PNG or WebP data URL.");
  }
  if (!model.configured) {
    throw new HttpError(503, "no_model_configured",
      "No remote model is set up on this server. The app keeps reading signs on the device.");
  }
  const started = performance.now();
  let reply;
  try {
    const response = await fetchImpl(model.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(model.key ? { Authorization: "Bearer " + model.key } : {}) },
      body: JSON.stringify({
        model: model.name, max_tokens: 8, temperature: 0,
        messages: [{ role: "user", content: [
          { type: "text", text: PROMPTS[hint] },
          { type: "image_url", image_url: { url: body.image } }
        ] }]
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error("model answered " + response.status);
    reply = await response.json();
  } catch (e) {
    throw new HttpError(502, "model_unreachable", "The remote model did not answer. The app keeps reading signs on the device.");
  }
  const text = reply?.choices?.[0]?.message?.content;
  return { label: parseLabel(text, hint), confidence: null, source: "remote:" + model.name,
    ms: Math.round(performance.now() - started) };
}

export function createServer({ root = ROOT, dev = false, env = process.env, fetchImpl = fetch } = {}) {
  const base = path.resolve(root);
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const route = url.pathname;
      const model = modelConfig(env);

      if (route === "/api/health") {
        if (req.method !== "GET") throw new HttpError(405, "method", "Use GET.");
        return send(res, 200, { ok: true, version: VERSION, model: { configured: model.configured, name: model.name } });
      }
      if (route === "/api/recognize") {
        if (req.method !== "POST") throw new HttpError(405, "method", "Use POST.");
        checkApiPost(req);
        return send(res, 200, await recognize(await readJson(req), model, fetchImpl));
      }
      if (route === "/api/dev/save-eval") {
        if (!dev) throw new HttpError(404, "not_found", "Not found.");
        if (req.method !== "POST") throw new HttpError(405, "method", "Use POST.");
        checkApiPost(req);
        const body = await readJson(req);
        if (typeof body.name !== "string" || !/^[a-z0-9-]{1,40}$/.test(body.name) || body.data === undefined) {
          throw new HttpError(400, "bad_name", "Send a \"name\" of lowercase letters, digits or dashes, and \"data\".");
        }
        const dir = path.join(base, "eval", "out");
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, body.name + ".json"), JSON.stringify(body.data));
        return send(res, 200, { ok: true, file: "eval/out/" + body.name + ".json" });
      }
      if (route.startsWith("/api/")) throw new HttpError(404, "not_found", "Not found.");

      if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "method", "Use GET.");
      const file = resolveStatic(base, route, { dev });
      if (!file) throw new HttpError(404, "not_found", "Not found.");
      let info;
      try { info = await stat(file); } catch (e) { throw new HttpError(404, "not_found", "Not found."); }
      if (!info.isFile()) throw new HttpError(404, "not_found", "Not found.");
      const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
      const data = req.method === "HEAD" ? "" : await readFile(file);
      return send(res, 200, data, { "Content-Type": type, "Content-Length": info.size });
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.code, message: e.message });
      return send(res, 500, { error: "server_error", message: "Something went wrong on the server." });
    }
  });
}

// A start-up error in plain words, for the two a person can fix (port busy, port not allowed).
// Anything else: null, and the normal error is shown.
export function listenProblem(err, port) {
  if (err?.code === "EADDRINUSE") return "Port " + port + " is already in use, maybe by an earlier copy of Countersign. Close that Terminal window, or start on another port: node server/server.mjs --port 8820 and then open http://127.0.0.1:8820 in Chrome.";
  if (err?.code === "EACCES") return "Port " + port + " needs special permission. Use a number above 1024, like: node server/server.mjs --port 8820 and then open http://127.0.0.1:8820 in Chrome.";
  return null;
}

// Started directly: node server/server.mjs [--port 8812] [--host 127.0.0.1] [--dev]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const port = Number(option("--port", process.env.PORT || 8812));
  const host = option("--host", "127.0.0.1");
  const dev = args.includes("--dev");
  const server = createServer({ dev });
  server.on("error", (err) => {
    const plain = listenProblem(err, port);
    if (!plain) throw err;
    console.error(plain);
    process.exit(1);
  });
  server.listen(port, host, () => {
    const model = modelConfig();
    console.log("Countersign is at http://" + host + ":" + port + "/" + (dev ? "  (dev mode)" : ""));
    console.log(model.configured ? "Remote model: " + model.name : "Remote model: not set up. Signs are read on the device.");
  });
}
