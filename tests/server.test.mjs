import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir, readFile, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer, resolveStatic, parseLabel, modelConfig, VERSION, listenProblem } from "../server/server.mjs";

const IMAGE = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
let root;
const open = [];

async function start(options = {}) {
  const server = createServer({ root, env: {}, ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  open.push(server);
  return "http://127.0.0.1:" + server.address().port;
}
const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
  body: typeof body === "string" ? body : JSON.stringify(body) });

before(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "countersign-"));
  await writeFile(path.join(root, "index.html"), "<h1>hi</h1>");
  await writeFile(path.join(root, ".secret"), "nope");
  await mkdir(path.join(root, ".git"));
  await writeFile(path.join(root, ".git", "config"), "nope");
  await mkdir(path.join(root, "src"));
  await writeFile(path.join(root, "src", "a.js"), "export const a = 1;");
});
after(async () => {
  await Promise.all(open.map((s) => new Promise((resolve) => s.close(resolve))));
  await rm(root, { recursive: true, force: true });
});

test("health says the server is up and no model is set", async () => {
  const base = await start();
  const res = await fetch(base + "/api/health");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, version: VERSION, model: { configured: false, name: null } });
});

test("health names the model when one is set, and never leaks its address or key", async () => {
  const base = await start({ env: { COUNTERSIGN_MODEL_URL: "http://pc.example:1234/v1/chat/completions",
    COUNTERSIGN_MODEL_NAME: "test-vlm", COUNTERSIGN_MODEL_KEY: "secret-key" } });
  const text = await (await fetch(base + "/api/health")).text();
  assert.deepEqual(JSON.parse(text).model, { configured: true, name: "test-vlm" });
  assert.ok(!text.includes("pc.example") && !text.includes("secret-key"));
});

test("static files: index, nested file, content type", async () => {
  const base = await start();
  const index = await fetch(base + "/");
  assert.equal(index.status, 200);
  assert.match(index.headers.get("content-type"), /text\/html/);
  assert.equal(await index.text(), "<h1>hi</h1>");
  const js = await fetch(base + "/src/a.js");
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("static files: the whole-sign .tflite file comes back as raw bytes, unchanged", async () => {
  const bytes = Buffer.from([0x1c, 0, 0, 0, 0x54, 0x46, 0x4c, 0x33, 0xff, 0x00]);
  await mkdir(path.join(root, "models"), { recursive: true });
  await writeFile(path.join(root, "models", "m.tflite"), bytes);
  const base = await start();
  const res = await fetch(base + "/models/m.tflite");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/octet-stream");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
});

test("static files: no dotfiles, no .git, no escape, no folder listing, no missing file", async () => {
  const base = await start();
  for (const p of ["/.secret", "/.git/config", "/src", "/src/", "/nope.txt", "/%2e%2e/%2e%2e/etc/passwd", "/src/%00"]) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
  assert.equal(resolveStatic(root, "/../../etc/passwd"), null);
  assert.equal(resolveStatic(root, "/src/../../x"), null);
  assert.equal(resolveStatic(root, "/%zz"), null);
});

test("recognize: clear 503 when no model is set up", async () => {
  const base = await start();
  const res = await post(base + "/api/recognize", { image: IMAGE });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "no_model_configured");
});

test("recognize: rejects a bad body, a bad image and a wrong method", async () => {
  const base = await start();
  assert.equal((await post(base + "/api/recognize", "not json")).status, 400);
  assert.equal((await post(base + "/api/recognize", { image: "http://evil.example/x.jpg" })).status, 400);
  assert.equal((await post(base + "/api/recognize", {})).status, 400);
  assert.equal((await fetch(base + "/api/recognize")).status, 405);
  assert.equal((await fetch(base + "/api/unknown")).status, 404);
});

test("recognize: rejects a body over 2 MB", async () => {
  const base = await start();
  const res = await post(base + "/api/recognize", { image: "data:image/jpeg;base64," + "A".repeat(2.2 * 1024 * 1024) });
  assert.equal(res.status, 413);
});

test("recognize: forwards the image to the model and returns a clean label", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: " b. " } }] }), { status: 200 });
  };
  const base = await start({ fetchImpl, env: { COUNTERSIGN_MODEL_URL: "http://pc.example/v1/chat/completions",
    COUNTERSIGN_MODEL_NAME: "test-vlm", COUNTERSIGN_MODEL_KEY: "k" } });
  const res = await post(base + "/api/recognize", { image: IMAGE, hint: "letter" });
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.label, "B");
  assert.equal(out.source, "remote:test-vlm");
  assert.equal(out.confidence, null);
  assert.equal(typeof out.ms, "number");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "http://pc.example/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, "Bearer k");
  assert.equal(calls[0].body.messages[0].content[1].image_url.url, IMAGE);
});

test("recognize: a model that is down gives 502, not a crash", async () => {
  const env = { COUNTERSIGN_MODEL_URL: "http://pc.example/v1" };
  const down = await start({ env, fetchImpl: async () => { throw new Error("refused"); } });
  assert.equal((await post(down + "/api/recognize", { image: IMAGE })).status, 502);
  const bad = await start({ env, fetchImpl: async () => new Response("oops", { status: 500 }) });
  assert.equal((await post(bad + "/api/recognize", { image: IMAGE })).status, 502);
});

test("parseLabel keeps only usable answers", () => {
  assert.equal(parseLabel("a", "letter"), "A");
  assert.equal(parseLabel("**L**", "letter"), "L");
  assert.equal(parseLabel("?", "letter"), null);
  assert.equal(parseLabel("The letter is A", "letter"), null);
  assert.equal(parseLabel("", "letter"), null);
  assert.equal(parseLabel(undefined, "letter"), null);
  assert.equal(parseLabel("Thank You.", "sign"), "thank you");
  assert.equal(parseLabel("I am not sure what this sign could possibly be", "sign"), null);
});

test("modelConfig reads only the environment", () => {
  assert.deepEqual(modelConfig({}), { configured: false, url: "", name: null, key: "" });
  assert.equal(modelConfig({ COUNTERSIGN_MODEL_URL: "http://x" }).name, "model");
});

test("dev save: off by default, on with dev, and the name cannot escape the folder", async () => {
  const off = await start();
  assert.equal((await post(off + "/api/dev/save-eval", { name: "x", data: 1 })).status, 404);
  const on = await start({ dev: true });
  assert.equal((await post(on + "/api/dev/save-eval", { name: "../evil", data: 1 })).status, 400);
  assert.equal((await post(on + "/api/dev/save-eval", { name: "x" })).status, 400);
  const ok = await post(on + "/api/dev/save-eval", { name: "landmarks-1", data: { a: [1, 2] } });
  assert.equal(ok.status, 200);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, "eval", "out", "landmarks-1.json"), "utf8")), { a: [1, 2] });
});

test("start-up problems come out in plain words", () => {
  const busy = Object.assign(new Error("listen EADDRINUSE"), { code: "EADDRINUSE" });
  assert.equal(listenProblem(busy, 8812),
    "Port 8812 is already in use, maybe by an earlier copy of Countersign. Close that Terminal window, or start on another port: node server/server.mjs --port 8820 and then open http://127.0.0.1:8820 in Chrome.");
  const denied = Object.assign(new Error("listen EACCES"), { code: "EACCES" });
  assert.equal(listenProblem(denied, 80), "Port 80 needs special permission. Use a number above 1024, like: node server/server.mjs --port 8820 and then open http://127.0.0.1:8820 in Chrome.");
  assert.equal(listenProblem(Object.assign(new Error("x"), { code: "EOTHER" }), 8812), null);   // anything else: the normal error
  assert.equal(listenProblem(null, 8812), null);
});

test("static files: explicit public allowlist blocks internal files and symlinks", async () => {
  const outside = await mkdtemp(path.join(os.tmpdir(), "countersign-outside-"));
  try {
    await writeFile(path.join(outside, "secret.txt"), "top-secret");
    await writeFile(path.join(root, "BATON.md"), "internal notes");
    await writeFile(path.join(root, "package.json"), "{}");
    await writeFile(path.join(root, "sw.js"), "// sw");
    await writeFile(path.join(root, "logo.svg"), "<svg/>");
    await writeFile(path.join(root, "logo-wordmark.svg"), "<svg/>");
    await writeFile(path.join(root, "manifest.webmanifest"), "{}");
    await writeFile(path.join(root, "demo.gif"), "GIF89a");
    await writeFile(path.join(root, "screenshot.png"), "PNG");
    await writeFile(path.join(root, "screenshot-phone.png"), "PNG");
    await mkdir(path.join(root, "server"), { recursive: true });
    await writeFile(path.join(root, "server", "server.mjs"), "// private");
    await mkdir(path.join(root, "eval"), { recursive: true });
    await writeFile(path.join(root, "eval", "eval.html"), "<h1>eval</h1>");
    await symlink(path.join(outside, "secret.txt"), path.join(root, "src", "escape.js"));
    await symlink(path.join(root, "server", "server.mjs"), path.join(root, "src", "leak.mjs"));

    const base = await start();
    for (const okPath of ["/sw.js", "/logo.svg", "/logo-wordmark.svg", "/manifest.webmanifest", "/demo.gif", "/screenshot.png", "/screenshot-phone.png"]) {
      assert.equal((await fetch(base + okPath)).status, 200, "should allow " + okPath);
    }
    for (const blocked of ["/BATON.md", "/package.json", "/server/server.mjs", "/eval/eval.html", "/src/escape.js", "/src/leak.mjs"]) {
      assert.equal((await fetch(base + blocked)).status, 404, "should block " + blocked);
    }
    assert.equal(resolveStatic(root, "/src/escape.js"), null);
    assert.equal(resolveStatic(root, "/src/leak.mjs"), null);

    // dev mode still allows eval/ harness files while keeping server/ and symlinks blocked.
    const devBase = await start({ dev: true });
    assert.equal((await fetch(devBase + "/eval/eval.html")).status, 200);
    assert.equal((await fetch(devBase + "/server/server.mjs")).status, 404);
    assert.equal((await fetch(devBase + "/src/escape.js")).status, 404);
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test("API POST CSRF defense: requires application/json (415) and rejects cross-origin headers (403)", async () => {
  const base = await start({ dev: true });
  const endpoints = ["/api/recognize", "/api/dev/save-eval"];
  for (const ep of endpoints) {
    // Non-JSON or missing Content-Type -> 415
    assert.equal((await fetch(base + ep, { method: "POST", body: "{}" })).status, 415, ep + " missing content-type");
    assert.equal((await fetch(base + ep, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status, 415, ep + " text/plain");
    assert.equal((await fetch(base + ep, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "a=1" })).status, 415, ep + " form");

    // Cross-origin Origin -> 403
    assert.equal((await fetch(base + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: "{}"
    })).status, 403, ep + " evil origin");
    assert.equal((await fetch(base + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:9999" },
      body: "{}"
    })).status, 403, ep + " other localhost port");
    assert.equal((await fetch(base + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "null" },
      body: "{}"
    })).status, 403, ep + " null origin");

    // Cross-site / same-site Sec-Fetch-Site -> 403
    assert.equal((await fetch(base + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" },
      body: "{}"
    })).status, 403, ep + " cross-site");
    assert.equal((await fetch(base + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "same-site" },
      body: "{}"
    })).status, 403, ep + " same-site");
  }

  // Same-origin Origin + Sec-Fetch-Site + application/json; charset=utf-8 passes CSRF checks.
  const sameOrigin = await fetch(base + "/api/dev/save-eval", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", Origin: base, "Sec-Fetch-Site": "same-origin" },
    body: JSON.stringify({ name: "csrf-ok", data: { ok: true } })
  });
  assert.equal(sameOrigin.status, 200);
});
