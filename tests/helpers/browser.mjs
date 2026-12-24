// A real browser for tests/screen.test.mjs. Nothing to install for the other tests: without Playwright
// on the computer, the screen tests are skipped. To run them, say where Playwright and (if its own
// browser isn't there) Chrome are:
//   COUNTERSIGN_PLAYWRIGHT=/path/to/playwright-core/index.mjs COUNTERSIGN_CHROME=/path/to/chrome npm test
// Everything stays on this computer: every request to another site is refused, the phone link's
// helper is a pretend one that joins two tabs, and the microphone, camera and voice are off.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "../../server/server.mjs";

async function playwright() {
  for (const from of [process.env.COUNTERSIGN_PLAYWRIGHT, "playwright-core", "playwright"]) {
    if (!from) continue;
    try { const m = await import(from); return m.chromium || m.default?.chromium; } catch { /* try the next one */ }
  }
  return null;
}
export const chromium = await playwright();

// Stands in for PeerJS: two tabs of one browser find each other over a BroadcastChannel.
const PRETEND_PEER = `(() => {
  const on = (o) => { const h = {}; o.on = (n, f) => (h[n] ||= []).push(f); o.fire = (n, x) => (h[n] || []).forEach((f) => f(x)); return o; };
  const air = new BroadcastChannel("pretend-peer");
  window.Peer = class {
    constructor(id) {
      this.id = id || "guest-" + Math.random().toString(36).slice(2); this.links = {}; on(this);
      air.addEventListener("message", ({ data: m }) => {
        if (m.to !== this.id) return;
        if (m.ask) { const c = this.link(m.from, m.line); this.fire("connection", c); c.fire("open"); air.postMessage({ to: m.from, line: m.line, joined: 1 }); return; }
        const c = this.links[m.line];
        if (!c) return;
        if (m.joined) c.fire("open"); else if (m.end) { if (c.open) { c.open = false; c.fire("close"); } } else c.fire("data", m.data);
      });
      setTimeout(() => this.fire("open"), 10);
    }
    link(to, line) {
      const c = on({ open: true });
      c.send = (data) => { if (c.open) air.postMessage({ to, line, data }); };
      c.close = () => { if (!c.open) return; c.open = false; air.postMessage({ to, line, end: 1 }); setTimeout(() => c.fire("close"), 0); };
      return (this.links[line] = c);
    }
    connect(to) { const line = Math.random().toString(36).slice(2), c = this.link(to, line); setTimeout(() => air.postMessage({ to, line, ask: 1, from: this.id }), 10); return c; }
    destroy() {}
  };
})();`;
const PRETEND_QR = `window.qrcode = () => ({ addData() {}, make() {}, createSvgTag: () => "<svg viewBox='0 0 1 1'><path d='M0 0h1v1z'/></svg>" });`;

function quiet() {
  // A pretend speech service the test drives by hand (window.heard), and no real microphone or voice.
  window.webkitSpeechRecognition = window.SpeechRecognition = class {
    constructor() { window.heard = this; }
    start() {}
    stop() { this.onend?.(); }
  };
  try { navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error("off in tests")); } catch { /* none here */ }
  Object.defineProperty(window, "Translator", { value: undefined, configurable: true });
  Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [] }, configurable: true });
}

export async function startBrowser() {
  const server = createServer();
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const profile = await mkdtemp(join(tmpdir(), "countersign-tests-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.COUNTERSIGN_CHROME || undefined, args: ["--mute-audio"], serviceWorkers: "block",
  });
  context.setDefaultTimeout(5000);
  await context.route((url) => url.hostname !== "127.0.0.1", (route) => {
    const url = route.request().url();
    const body = /peerjs/.test(url) ? PRETEND_PEER : /qrcode/.test(url) ? PRETEND_QR : null;
    return body ? route.fulfill({ contentType: "text/javascript", body }) : route.abort();
  });
  await context.addInitScript(quiet);
  return {
    // open("?place=office", 375): one tab at that width; phones 667 tall (a small phone), others 800.
    async open(address, width = 1280, height = width < 700 ? 667 : 800) {
      const tab = await context.newPage();
      await tab.setViewportSize({ width, height });
      tab.problems = [];
      tab.on("pageerror", (e) => tab.problems.push(e.message));
      await tab.goto(address.startsWith("http") ? address : base + address, { waitUntil: "load" });
      await tab.waitForTimeout(150);
      return tab;
    },
    async stop() {
      await context.close();
      server.closeAllConnections();
      await new Promise((ok) => server.close(ok));
      await rm(profile, { recursive: true, force: true });
    },
  };
}

// Is all of it on the screen right now, with nothing drawn over its middle?
export const inView = (tab, selector) => tab.locator(selector).first().evaluate((el) => {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height || r.top < 0 || r.left < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) return false;
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!top && (el.contains(top) || top.contains(el));
}).catch(() => false);
