// Works at a real counter (Dec 11): sw.js keeps a copy of the app's own files, so a reload on bad or
// no wifi still opens the page (typing, phrase buttons, Clear, the alphabet). Live captions, the phone
// link and the camera reader still need the internet; the page already says so in plain words.
// The service worker runs here in a fake browser: fake caches, fake fetch, fake clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const code = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const ORIGIN = "https://shop.example";

function harness({ network, store = new Map() }) {   // store: url -> body (one cache is enough); pass one in to restart the worker
  const listeners = {};
  const cache = {
    put: async (req, res) => { store.set(typeof req === "string" ? new URL(req, ORIGIN + "/").href : req.url, res.body); },
    match: async (req) => { const u = typeof req === "string" ? new URL(req, ORIGIN + "/").href : req.url; return store.has(u) ? { body: store.get(u), ok: true, status: 200, fromCache: true, text: async () => store.get(u), blob: async () => store.get(u), headers: { get: () => "text/javascript" } } : undefined; },
    delete: async (req) => store.delete(typeof req === "string" ? new URL(req, ORIGIN + "/").href : req.url),
    // Like the real one: one failed file fails the whole install.
    addAll: async (urls) => { for (const u of urls) { const r = await network(new URL(u, ORIGIN + "/").href); if (!r.ok) throw new TypeError("addAll: " + u + " " + r.status); store.set(new URL(u, ORIGIN + "/").href, r.body); } },
  };
  const deleted = [];
  const self = {
    location: { origin: ORIGIN, href: ORIGIN + "/sw.js" },
    registration: { scope: ORIGIN + "/" },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async () => cache,
    match: async (req) => cache.match(req),
    keys: async () => ["countersign-old", ...Object.keys({})],
    delete: async (k) => { deleted.push(k); return true; },
  };
  const fetchOptions = [];
  const fetch = async (req, opts) => {
    fetchOptions.push(opts);
    const signal = opts && opts.signal;
    const r = await (signal ? Promise.race([network(typeof req === "string" ? req : req.url),
      new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("AbortError"))))]) : network(typeof req === "string" ? req : req.url));
    const make = () => ({ headers: { get: (h) => (h.toLowerCase() === "content-type" ? "text/javascript" : "x") }, ...r, clone: make, blob: async () => r.body });   // like a real response: a copy can be copied again
    return make();
  };
  const made = [];
  class Response { constructor(body, init = {}) { this.body = body; this.init = init; this.status = init.status || 200; this.ok = this.status < 300; this.type = "basic"; made.push(this); } }
  const ctx = { self, caches, fetch, Response, URL, Promise, setTimeout, clearTimeout, console, JSON, Date, AbortController };
  vm.runInNewContext(code, ctx);
  const run = (event, extra = {}) => new Promise((resolve, reject) => {
    let waited = null;
    listeners[event]({ ...extra, waitUntil: (p) => { waited = p; }, respondWith: (p) => { Promise.resolve(p).then(resolve, reject); } });
    if (event !== "fetch") Promise.resolve(waited).then(resolve, reject);
  });
  const kept = [];   // promises passed to event.waitUntil: the browser keeps the script awake for them
  const fetchEvent = (path, method = "GET", mode = "cors", ids = {}) => {
    let responded = false;
    const req = { url: new URL(path, ORIGIN + "/").href, method, mode };
    return new Promise((resolve, reject) => {
      listeners.fetch({ request: req, ...ids, waitUntil: (p) => { kept.push(p); }, respondWith: (p) => { responded = true; Promise.resolve(p).then(resolve, reject); } });
      setTimeout(() => { if (!responded) resolve("not handled"); }, 0);
    });
  };
  const breakCache = () => { cache.match = async () => { throw new Error("storage broken"); }; caches.match = cache.match; };
  const idle = () => new Promise((r) => setTimeout(r, 20));   // let background saving finish
  return { store, run, fetchEvent, deleted, listeners, breakCache, idle, fetchOptions, ctx, kept, made };
}

const ok = (body) => async () => ({ ok: true, status: 200, type: "basic", body });
const down = async () => { throw new TypeError("Failed to fetch"); };

test("on install it saves the page itself", async () => {
  const h = harness({ network: async (u) => ({ ok: true, status: 200, body: "copy of " + u }) });
  await h.run("install");
  assert.ok(h.store.has(ORIGIN + "/"));
  assert.ok(h.store.has(ORIGIN + "/index.html"));
});

test("online: always the newest file from the network", async () => {
  let version = "v1";
  const h = harness({ network: async () => ({ ok: true, status: 200, type: "basic", body: version }) });
  assert.equal((await h.fetchEvent("/src/ui/captions-first.js")).body, "v1");
  version = "v2";
  assert.equal((await h.fetchEvent("/src/ui/captions-first.js")).body, "v2");
});

test("no wifi: the saved copy opens instead of an error page", async () => {
  let net = ok("saved page");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  net = down;
  const r = await h.fetchEvent("/index.html");
  assert.equal(r.body, "saved page");
  assert.equal(r.fromCache, true);
});

test("no wifi, page opened by its folder address: falls back to the saved page", async () => {
  let net = ok("saved page");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  net = down;
  const r = await h.fetchEvent("/?layout=captions", "GET", "navigate");
  assert.equal(r.body, "saved page");
});

test("slow wifi: after 4 seconds with no answer, a page load uses the saved copy", async () => {
  let net = ok("saved");
  const h = harness({ network: (u) => net(u) });
  await h.fetchEvent("/index.html", "GET", "navigate");
  net = () => new Promise(() => {});   // never answers
  const t0 = Date.now();
  const r = await h.fetchEvent("/index.html", "GET", "navigate");
  assert.equal(r.body, "saved");
  const took = Date.now() - t0;
  assert.ok(took >= 3900 && took < 6000, "took " + took + " ms");
});

test("no wifi and nothing saved: the network error passes through (the browser shows its own page)", async () => {
  const h = harness({ network: down });
  await assert.rejects(h.fetchEvent("/", "GET", "navigate"));
});

// Review of 78d7806: a fresh page with an old saved module (or the reverse) can break the page.
test("slow wifi never mixes old and new script files: only page loads switch to the saved copy on a timer", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.fetchEvent("/src/ui/captions-first.js");
  net = () => new Promise(() => {});
  const r = await Promise.race([h.fetchEvent("/src/ui/captions-first.js"), new Promise((res) => setTimeout(() => res("still waiting"), 4500))]);
  assert.equal(r, "still waiting");
});

test("the saved-copy lookup failing never leaves a request hanging", async () => {
  const h = harness({ network: down });
  h.breakCache();
  await assert.rejects(h.fetchEvent("/index.html", "GET", "navigate"));
});

test("it leaves alone: other sites, saving data (POST), the test harness, the big model, the back end, and failed answers", async () => {
  const h = harness({ network: async () => ({ ok: false, status: 500, type: "basic", body: "error" }) });
  assert.equal(await h.fetchEvent("https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"), "not handled");
  assert.equal(await h.fetchEvent("/eval/whole-signs/run.html", "GET", "navigate"), "not handled");
  assert.equal(await h.fetchEvent("/src/signs/whole-signs.js?from=eval"), "not handled");
  assert.equal(await h.fetchEvent("/models/whole-signs/model.tflite"), "not handled");
  assert.equal(await h.fetchEvent("/api/health"), "not handled");
  assert.equal(await h.fetchEvent("/frames?i=3"), "not handled");
  assert.equal(await h.fetchEvent("/save", "POST"), "not handled");
  await h.fetchEvent("/src/ui/captions-first.js");
  assert.equal(h.store.has(ORIGIN + "/src/ui/captions-first.js"), false, "a 500 answer is never saved over a good copy");
});

test("old saved copies from an earlier version are removed", async () => {
  const h = harness({ network: ok("x") });
  await h.run("activate");
  assert.deepEqual(h.deleted, ["countersign-old"]);
});

test("the page turns the offline copy on, quietly, only where the browser supports it", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(page, /if \("serviceWorker" in navigator && location\.protocol !== "file:"\) \{\s*navigator\.serviceWorker\.register\("sw\.js"\)\.catch\(function \(\) \{\}\);/);
});

test("install saves every script module the page loads, so a first visit is enough (found in a real-Chrome run)", async (t) => {
  const { readFileSync, existsSync } = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const seen = new Set(), queue = ["index.html"];
  while (queue.length) {
    const f = queue.shift();
    const s = readFileSync(path.join(root, f), "utf8");
    for (const m of s.matchAll(/(?:from\s*|import\s*\(\s*)["']([^"']+)["']/g)) {
      if (/^https?:/.test(m[1])) continue;
      const r = path.posix.join(path.posix.dirname(f), m[1]);   // "/" on Windows too, like the addresses it is checked against
      if (!seen.has(r) && existsSync(path.join(root, r))) { seen.add(r); queue.push(r); }
    }
  }
  assert.ok(seen.size >= 10, "found " + seen.size);
  const h = harness({ network: async (u) => ({ ok: true, status: 200, body: u }) });
  await h.run("install");
  for (const f of seen) assert.ok(h.store.has(ORIGIN + "/" + f), "not saved at install: " + f);
  assert.ok(h.store.has(ORIGIN + "/models/letters-knn.json"), "the letter reader's data");
  // Every saved file must be published (tracked by git), or the real install fails as a whole.
  // Skipped, with the reason, in a copy that is not a git folder (for example a ZIP download).
  const { execFileSync } = await import("node:child_process");
  let listed = null;
  try { listed = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { /* not a git copy */ }
  if (listed === null) { t.diagnostic("not a git copy: the 'saved files are in git' check is skipped"); return; }
  const tracked = new Set(listed.split("\n"));
  for (const u of h.store.keys()) {
    const f = u.slice(ORIGIN.length + 1);
    if (f) assert.ok(tracked.has(f), "saved at install but not in git: " + f);
  }
});

// Review 2 of the offline copy (2:26 AM).
test("a tab whose page came from the saved copy gets its other files from the saved copy too (no mixing)", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  net = () => new Promise(() => {});                       // wifi stalls: the page comes from the saved copy
  const page = await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "tab1" });
  assert.equal(page.body, "v1");
  net = ok("v2");                                           // wifi is back a moment later
  const mod = await h.fetchEvent("/src/ui/captions-first.js", "GET", "cors", { clientId: "tab1" });
  assert.equal(mod.body, "v1", "same version as the page it belongs to");
  const other = await h.fetchEvent("/src/ui/captions-first.js", "GET", "cors", { clientId: "tab2" });
  assert.equal(other.body, "v2", "a tab with a fresh page keeps getting fresh files");
});

test("a ?layout= link is saved as the one app page, so an old copy of it can't come back", async () => {
  let net = ok("new page");
  const h = harness({ network: (u) => net(u) });
  await h.fetchEvent("/?layout=captions", "GET", "navigate");
  await h.idle();
  assert.equal(h.store.has(ORIGIN + "/?layout=captions"), false);
  assert.equal(h.store.get(ORIGIN + "/index.html"), "new page");
  net = down;
  assert.equal((await h.fetchEvent("/?layout=classic", "GET", "navigate")).body, "new page");
});

test("other pages on the site (TRY-IT.md, /api) are not turned into the app when offline", async () => {
  const h = harness({ network: down });
  assert.equal(await h.fetchEvent("/TRY-IT.md", "GET", "navigate"), "not handled");
  assert.equal(await h.fetchEvent("/api/health", "GET", "navigate"), "not handled");
});

// Review 3 of the offline copy (2:44 AM): the saved copy is one matching set, and survives a restart.
const FILES = ["/index.html", "/src/ui/captions-first.js", "/src/signs/whole-signs.js", "/models/letters-knn.json"];
test("a fresh page load saves the page and all its files again, together", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  h.ctx.RESAVE_MS = 0;
  await h.run("install");
  net = ok("v2");
  assert.equal((await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" })).body, "v2");
  await h.idle();
  for (const f of FILES) assert.equal(h.store.get(ORIGIN + f), "v2", f);
});

test("if any file fails while saving, the old matching set stays as it was", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  h.ctx.RESAVE_MS = 0;
  await h.run("install");
  net = async (u) => (u.endsWith("whole-signs.js") ? { ok: false, status: 503, type: "basic", body: "busy" } : { ok: true, status: 200, type: "basic", body: "v2" });
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  await h.idle();
  for (const f of FILES) assert.equal(h.store.get(ORIGIN + f), "v1", f);
});

test("a single file loaded on its own never changes the saved set (a new page with an old script)", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  net = ok("v2");
  assert.equal((await h.fetchEvent("/src/signs/whole-signs.js", "GET", "cors", { clientId: "t" })).body, "v2");
  await h.idle();
  assert.equal(h.store.get(ORIGIN + "/src/signs/whole-signs.js"), "v1");
});

test("a tab given the saved page is still remembered after the browser restarts the offline script", async () => {
  let net = ok("v1");
  const first = harness({ network: (u) => net(u) });
  await first.run("install");
  net = () => new Promise(() => {});
  assert.equal((await first.fetchEvent("/", "GET", "navigate", { resultingClientId: "tab1" })).body, "v1");
  await first.idle();
  net = ok("v2");
  const restarted = harness({ network: (u) => net(u), store: first.store });
  assert.equal((await restarted.fetchEvent("/src/signs/whole-signs.js", "GET", "cors", { clientId: "tab1" })).body, "v1");
  assert.equal((await restarted.fetchEvent("/src/signs/whole-signs.js", "GET", "cors", { clientId: "tab2" })).body, "v2");
});

test("install and saving skip the browser's own short-term cache, so a stale file is never saved", async () => {
  const h = harness({ network: ok("v1") });
  await h.run("install");
  assert.ok(h.fetchOptions.length >= 10);
  for (const o of h.fetchOptions) assert.equal(o && o.cache, "no-cache");
});

// Found in real Chrome, 3:00 AM: holding 15 unread downloads open used up the browser's 6 connections
// to the server, so the rest never started and the install hung. Each file must be read as it arrives.
test("saving reads each file as soon as it arrives (no unread downloads held open)", () => {
  const part = (name) => code.slice(code.indexOf(name), code.indexOf("\n}\n", code.indexOf(name)));
  assert.match(part("function saveSet(signal) {"), /fetch\(u, \{ cache: "no-cache", signal: signal \}\)\.then\(read\(u\)\)/);
  assert.match(part("function read(u) {"), /return res\.blob\(\)\.then\(function \(b\) \{/);
});

// Code review, Dec 11, 3:05 AM (review of the matching-set change).
test("two page loads at once never write two sets over each other (one save at a time)", async () => {
  let hold = false, release;
  const gate = new Promise((r) => { release = r; });
  const h = harness({ network: async () => { if (hold) await gate; return { ok: true, status: 200, type: "basic", body: hold ? "v2" : "v1" }; } });
  await h.run("install");
  hold = true;
  h.ctx.RESAVE_MS = 0;
  const before = h.fetchOptions.length;
  const a = h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t1" });
  const b = h.fetchEvent("/?layout=classic", "GET", "navigate", { resultingClientId: "t2" });
  release(); await a; await b; await h.idle();
  // 2 page loads + ONE save of the listed files, not two
  assert.equal(h.fetchOptions.length - before, 2 + h.ctx.LISTED.length);
});

test("a save that finished under a minute ago is not repeated on the next page load", async () => {
  const h = harness({ network: ok("v1") });
  await h.run("install");
  const before = h.fetchOptions.length;
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  await h.idle();
  assert.equal(h.fetchOptions.length - before, 1, "only the page itself");
});

test("a fresh page load keeps the offline script awake until its save has finished", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  h.ctx.RESAVE_MS = 0;
  net = ok("v2");
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  assert.equal(h.kept.length, 1, "event.waitUntil was called");
  await h.kept[0];
  for (const f of FILES) assert.equal(h.store.get(ORIGIN + f), "v2", f);
});

test("the page in the saved set is checked with the server too, not taken from the browser's short-term copy", async () => {
  const h = harness({ network: ok("v1") });
  await h.run("install");
  h.ctx.RESAVE_MS = 0;
  const before = h.fetchOptions.length;
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  await h.kept[0];
  const saving = h.fetchOptions.slice(before + 1);   // after the page load itself
  assert.equal(saving.length, h.ctx.LISTED.length);
  for (const o of saving) assert.equal(o && o.cache, "no-cache");
});

test("saved tabs keep their order after a restart, so the newest 20 are the ones kept", async () => {
  const first = harness({ network: ok("v1") });
  await first.run("install");
  const off = harness({ network: down, store: first.store });
  for (const id of ["a", "b"]) await off.fetchEvent("/", "GET", "navigate", { resultingClientId: id });
  await off.idle();
  const later = harness({ network: down, store: first.store });
  for (let i = 0; i < 19; i++) await later.fetchEvent("/", "GET", "navigate", { resultingClientId: "c" + i });
  await later.idle();
  const tabs = JSON.parse(first.store.get(ORIGIN + "/saved-tabs.json?offline-copy"));
  assert.equal(tabs.length, 20);
  assert.ok(!tabs.includes("a"), "oldest dropped");
  assert.ok(tabs.includes("b"), "second oldest kept");
});

test("a saved file keeps only its file type, not size or compression headers from the download", async () => {
  const h = harness({ network: ok("v1") });
  await h.run("install");
  const saved = h.made.filter((r) => r.init && r.init.headers);
  assert.ok(saved.length >= h.ctx.LISTED.length);
  for (const r of saved) assert.deepEqual(Object.keys(r.init.headers), ["Content-Type"]);
});

// Second review, Dec 11, 3:07 AM: on bad wifi one download can stall forever.
test("a download that never finishes is given up after a time limit, and a later page load saves again", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  Object.assign(h.ctx, { RESAVE_MS: 0, RETRY_MS: 0, SAVE_TIMEOUT_MS: 30 });
  net = async (u) => (u.endsWith("whole-signs.js") ? new Promise(() => {}) : { ok: true, status: 200, type: "basic", body: "v2" });
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t1" });
  await h.kept[0];   // settles: the stalled save was given up
  for (const f of FILES) assert.equal(h.store.get(ORIGIN + f), "v1", "nothing from the stalled save " + f);
  net = ok("v3");
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t2" });
  await h.kept[1];
  for (const f of FILES) assert.equal(h.store.get(ORIGIN + f), "v3", f);
});

test("after a failed save, page loads in the next 10 seconds do not download everything again", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  h.ctx.RESAVE_MS = 0;
  net = async (u) => (u.endsWith("whole-signs.js") ? { ok: false, status: 503, type: "basic", body: "busy" } : { ok: true, status: 200, type: "basic", body: "v2" });
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t1" });
  await h.kept[0];
  let before = h.fetchOptions.length;
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t2" });
  await h.kept[1];
  assert.equal(h.fetchOptions.length - before, 1, "only the page");
  h.ctx.RETRY_MS = 0;
  before = h.fetchOptions.length;
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t3" });
  await h.kept[2];
  assert.equal(h.fetchOptions.length - before, 1 + h.ctx.LISTED.length, "tried again after the wait");
});

test("a page load that fails, or is served the saved copy, never keeps the offline script awake", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  net = down;
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t1" });
  assert.equal(await h.kept[0], null);
  h.ctx.SLOW_MS = 10;
  net = () => new Promise(() => {});
  assert.equal((await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t2" })).body, "v1");
  assert.equal(await h.kept[1], null);
});

// Third review, Dec 11: three small leftovers.
test("a page answer that arrives after the saved copy was served is cancelled, so it frees its connection", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  h.ctx.SLOW_MS = 10;
  let cancelled = 0;
  const late = (body) => () => new Promise((r) => setTimeout(() => r({ ok: true, status: 200, type: "basic", body }), 50));
  net = late({ cancel: async () => { cancelled++; } });
  assert.equal((await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t1" })).body, "v1");
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(cancelled, 1, "the late answer's download was cancelled");
  net = late(null);   // an answer with no body: nothing to cancel, and nothing breaks
  assert.equal((await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t2" })).body, "v1");
  await new Promise((r) => setTimeout(r, 100));
});

test("if storage fills up part-way through a save, the whole saved set is dropped (never a mix), and the next save puts a full set back", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  h.ctx.RESAVE_MS = 0;
  const cache = await h.ctx.caches.open();
  const put = cache.put;
  cache.put = async (req, res) => {
    if (res.body === "v2" && String(req).endsWith("whole-signs.js")) throw new Error("QuotaExceededError");
    if (res.body === "v2" && String(req).endsWith("index.html")) await new Promise((r) => setTimeout(r, 30));   // a slow write still running
    return put(req, res);
  };
  net = ok("v2");
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  await h.kept[0];
  await new Promise((r) => setTimeout(r, 60));   // let the slow write land too
  for (const u of h.ctx.LISTED) assert.equal(h.store.has(u), false, u + " should be gone, not mixed");
  cache.put = put; h.ctx.RETRY_MS = 0;   // room again: the next page load saves a full new set
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t2" });
  await Promise.all(h.kept);
  for (const u of h.ctx.LISTED) assert.equal(h.store.get(u), "v2", u);
});

// Review, Dec 11: a version that read the old set back first could never save again if one old file
// was unreadable. Saving must not depend on reading what is already saved.
test("an old saved file that cannot be read does not stop a new save", async () => {
  let net = ok("v1");
  const h = harness({ network: (u) => net(u) });
  await h.run("install");
  h.ctx.RESAVE_MS = 0;
  const cache = await h.ctx.caches.open();
  const match = cache.match;
  cache.match = async (req, ...rest) => {
    const hit = await match.call(cache, req, ...rest);
    if (hit && String(req).endsWith("whole-signs.js")) return Object.assign(Object.create(hit), { blob: async () => { throw new Error("unreadable"); } });
    return hit;
  };
  net = ok("v2");
  await h.fetchEvent("/", "GET", "navigate", { resultingClientId: "t" });
  await Promise.all(h.kept);
  for (const u of h.ctx.LISTED) assert.equal(h.store.get(u), "v2", u);
});
