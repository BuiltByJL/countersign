// Regression tests for live P0/P1 fixes (Dec 13, 2026):
// 1. WebRTC privacy/security: Clear ends phone link, max 1 active phone conn, disconnect ends peer (no QR reuse),
//    autoClearNow covers active phone + notes + customerInput + ownerInput, file:// protocol returns early.
// 2. Public wording: no "ASL live captions" contradiction in title, tagline, README or package.json.
// 3. Sign pipeline: moving: out.moving passed to sentence.frame(), and handleHand suppressed during active whole-sign segmentation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("../", import.meta.url);
const page = await readFile(new URL("index.html", root), "utf8");
const readme = await readFile(new URL("README.md", root), "utf8");
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));

const between = (a, b) => {
  const i = page.indexOf(a);
  assert.ok(i >= 0, "missing anchor: " + a);
  const j = page.indexOf(b, i + a.length);
  assert.ok(j > i, "missing end anchor: " + b);
  return page.slice(i, j);
};

// Extract the third <script> block (Text from a phone) and run it against a tiny fake DOM + mock PeerJS.
function bootPhoneScript({ protocol = "https:", href = "https://counter.example/" } = {}) {
  const scripts = [...page.matchAll(/<script(?:\s+type="([^"]+)")?>([\s\S]*?)<\/script>/g)];
  const phoneScript = scripts.find((m) => m[2].includes("// ---------- Text from a phone ----------"));
  assert.ok(phoneScript, "phone script block found");

  const mkEl = (id) => {
    const listeners = {};
    return {
      id, textContent: "", innerHTML: "", hidden: false, disabled: false,
      lastChild: { textContent: "Connect a phone" },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      click() { (listeners.click || []).forEach((fn) => fn()); }
    };
  };
  const els = {
    phoneBtn: mkEl("phoneBtn"),
    phoneStatus: mkEl("phoneStatus"),
    phoneState: mkEl("phoneState"),
    qrBox: mkEl("qrBox"),
    qr: mkEl("qr"),
    joinLink: mkEl("joinLink")
  };
  els.qrBox.hidden = true;

  const shown = [];
  const peers = [];
  const scriptsAdded = [];

  class FakePeer {
    constructor(id) {
      this.id = id;
      this.destroyed = false;
      this.handlers = {};
      peers.push(this);
    }
    on(ev, fn) { (this.handlers[ev] ||= []).push(fn); }
    emit(ev, ...args) { (this.handlers[ev] || []).forEach((fn) => fn(...args)); }
    destroy() { this.destroyed = true; }
  }

  function makeConn(name) {
    const handlers = {};
    const conn = {
      name,
      open: false,
      closed: false,
      sent: [],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); },
      emit(ev, ...args) { (handlers[ev] || []).forEach((fn) => fn(...args)); },
      send(msg) { this.sent.push(msg); },
      close() {
        if (this.closed) return;
        this.closed = true;
        this.open = false;
        this.emit("close");
      }
    };
    return conn;
  }

  const sandbox = {
    window: null,
    crypto: crypto.webcrypto,
    location: { protocol, href, hash: "" },
    setTimeout,
    clearTimeout,
    console: { warn() {} },
    document: {
      getElementById: (id) => els[id] || mkEl(id),
      createElement: () => ({ src: "", onload: null, onerror: null }),
      head: {
        appendChild(s) {
          scriptsAdded.push(s.src);
          queueMicrotask(() => s.onload && s.onload());
        }
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.CounterTalk = {
    show(text, from, label, newWord, viaPhone) { shown.push({ text, from, label, newWord, viaPhone }); },
    customerPhrases: []
  };
  sandbox.Peer = FakePeer;
  sandbox.qrcode = () => ({ addData() {}, make() {}, createSvgTag: () => "<svg/>" });

  vm.runInNewContext(phoneScript[2], sandbox);
  return { els, shown, peers, scriptsAdded, makeConn, talk: sandbox.CounterTalk };
}

test("phone link on file:// returns early and keeps the file-protocol error", async () => {
  const env = bootPhoneScript({ protocol: "file:", href: "file:///Users/test/index.html" });
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.match(env.els.phoneStatus.textContent, /can't work from a file/);
  assert.equal(env.els.phoneBtn.disabled, false);
  assert.equal(env.scriptsAdded.length, 0);
  assert.equal(env.peers.length, 0);
});

test("phone link caps connections to 1 and blocks messages from evicted or closed phones", async () => {
  const env = bootPhoneScript();
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(env.peers.length, 1);
  const p1 = env.peers[0];
  p1.emit("open");
  assert.equal(env.els.phoneState.textContent, "waiting");
  assert.equal(env.els.qrBox.hidden, false);

  const c1 = env.makeConn("c1");
  p1.emit("connection", c1);
  c1.open = true;
  c1.emit("open");
  c1.emit("data", { t: "join", clearsOnExit: true });
  assert.equal(env.els.phoneState.textContent, "1 phone");
  assert.equal(env.els.qrBox.hidden, true);

  // Second phone connects: c1 must be closed, peer stays alive for c2.
  const c2 = env.makeConn("c2");
  p1.emit("connection", c2);
  c2.open = true;
  c2.emit("open");
  c2.emit("data", { t: "join", clearsOnExit: true });
  assert.equal(c1.closed, true, "older connection closed immediately");
  assert.equal(p1.destroyed, false, "closing older connection must not kill active peer");
  assert.equal(env.els.phoneState.textContent, "1 phone");

  // Evicted phone cannot inject captions/TTS and does not receive staff relay.
  c1.emit("data", { t: "msg", text: "evicted-spam" });
  assert.equal(env.shown.length, 0);
  c2.emit("data", { t: "msg", text: "hello from c2" });
  assert.equal(env.shown.length, 1);
  assert.equal(env.shown[0].text, "hello from c2");

  const c1SentBefore = c1.sent.length;
  env.talk.relay("Your order is ready", "owner");
  assert.equal(c1.sent.length, c1SentBefore, "evicted phone receives no relayed captions");
  assert.deepEqual({ ...c2.sent.at(-1) }, { t: "msg", from: "owner", text: "Your order is ready" });
});

test("phone disconnect ends the peer instead of re-showing the old QR Peer ID", async () => {
  const env = bootPhoneScript();
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  const p1 = env.peers[0];
  p1.emit("open");
  const c1 = env.makeConn("c1");
  p1.emit("connection", c1);
  c1.open = true;
  c1.emit("open");
  c1.emit("data", { t: "join", clearsOnExit: true });

  c1.close();
  assert.equal(p1.destroyed, true, "peer destroyed on disconnect so old Peer ID cannot be reused");
  assert.equal(env.els.qrBox.hidden, true);
  assert.equal(env.els.joinLink.textContent, "");
  assert.equal(env.els.phoneState.textContent, "off");
  assert.equal(env.els.phoneBtn.lastChild.textContent, "Connect a phone");
  assert.match(env.els.phoneStatus.textContent, /new code/i);

  // Starting again generates a fresh Peer ID.
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(env.peers.length, 2);
  assert.notEqual(env.peers[1].id, p1.id);
});

test("endPhone disconnects active peer cleanly for both Clear and auto-clear", async () => {
  const env = bootPhoneScript();
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  const p1 = env.peers[0];
  p1.emit("open");
  assert.equal(env.talk.hasPhone(), true);

  env.talk.endPhone();
  assert.equal(p1.destroyed, true);
  assert.equal(env.talk.hasPhone(), false);
  assert.equal(env.els.phoneState.textContent, "off");
  assert.match(env.els.phoneStatus.textContent, /Phone link ended for privacy/);

  // Reconnect and end via auto-clear reason.
  env.els.phoneBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  const p2 = env.peers[1];
  p2.emit("open");
  env.talk.endPhone("auto");
  assert.equal(p2.destroyed, true);
  assert.match(env.els.phoneStatus.textContent, /5 quiet minutes/);
});

test("autoClearNow runs when only phone link or ownerInput/customerInput/notes is active, and skips empty screen", () => {
  const fn = between("function autoClearNow() {", "\n  }\n");
  assert.match(fn, /hasTyped = !!\(changed \|\| \$\("notes"\)\.value \|\| \$\("customerInput"\)\.value \|\| \$\("ownerInput"\)\.value\)/);
  assert.match(fn, /hasPhone = !!\(window\.CounterTalk\.hasPhone && window\.CounterTalk\.hasPhone\(\)\)/);
  assert.match(fn, /if \(!lastFinal && !history\.firstChild && !message\.textContent && !hasTyped && !hasPhone && !activeMedia && !\$\("speakToggle"\)\.checked\) return;/);
  // Run the actual early wipe, post-wipe hooks and idle check in the same fake document.
  const clearSrc = between("var CounterVisit =", "</script>") +
    between("CounterVisit.reset = function (reason)", "\n  };") + "\n  };";
  const autoSrc = between("function autoClearNow() {", "\n  }\n") + "\n  }";
  const mkNode = () => ({
    hidden: true, textContent: "", innerHTML: "", value: "", className: "", firstChild: null,
    classList: { remove() {} }, removeAttribute() {}, addEventListener() {},
    cloneNode() { return { ...this }; }, replaceWith(next) { nodes[this.id] = next; }
  });
  const nodes = {
    clearedNote: mkNode(), display: mkNode(), who: mkNode(), message: mkNode(),
    interim: mkNode(), zhEl: mkNode(), earlier: mkNode(), srLog: mkNode(), history: mkNode(),
    notes: mkNode(), customerInput: mkNode(), ownerInput: mkNode()
  };
  let phoneActive = false;
  const endCalls = [], langs = [];
  for (const id of ["zhNote", "zhGet", "zhHelp", "teachWord"]) nodes[id] = mkNode();
  Object.assign(nodes, { speakToggle: { checked: false }, capStopped: mkNode(), typeInstead: mkNode(), interpreterStep: mkNode(), flipBtn: { setAttribute() {} } });
  const ctx = {
    $: (id) => nodes[id], say: text => text, updateZh() {}, zhSayTimer: null,
    clearedNote: nodes.clearedNote, display: nodes.display, who: nodes.who, message: nodes.message,
    interim: nodes.interim, zhEl: nodes.zhEl, earlier: nodes.earlier, srLog: nodes.srLog, history: nodes.history,
    lang: "en", rec: null, browserTr: null, autoClearToggle: {}, armAutoClear() {}, cueTimer: null, lastKind: null, lastFinal: null,
    clearTimeout() {}, updateCount() {}, setLang: (l) => langs.push(l), SR: null, listening: false, stopping: false, status: mkNode(),
    document: { getElementById(id) { const el = nodes[id] ||= mkNode(); el.id = id; return el; } },
    places: { setTurn() {}, fillHint() {}, forgetTyping() {} },
    window: {
      addEventListener() {}, speechSynthesis: null,
      CounterTalk: {
        hasPhone: () => phoneActive,
        endPhone: (reason) => { if (!phoneActive) return; endCalls.push(reason ?? "manual"); phoneActive = false; },
        onClear: () => {}
      }
    }
  };
  vm.runInNewContext(`${clearSrc}\n${autoSrc}\nthis.clearScreen = CounterVisit.clear; this.autoClearNow = autoClearNow;`, ctx);

  // Even broken hooks see blank fields. The rest of the hooks must still run.
  const observed = [];
  for (const id of ["ownerInput", "customerInput", "teachWord", "notes"]) nodes[id].value = id;
  ctx.window.speechSynthesis = { cancel() {
    observed.push(...["ownerInput", "customerInput", "teachWord", "notes"].map(id => nodes[id].value));
    throw Error("speech unavailable");
  } };
  ctx.browserTr = { clear() { throw Error("translator unavailable"); } };
  ctx.window.CounterTalk.freshStart = () => {
    observed.push("layout");
    nodes.ownerInput.value = "old draft";
    throw Error("interrupted redraw");
  };
  ctx.clearScreen();
  assert.deepEqual(observed, ["", "", "", "", "layout"]);
  assert.equal(nodes.updateWarning.hidden, false);
  assert.equal(nodes.ownerInput.value, "", "a failed redraw cannot put back the previous draft");
  ctx.window.CounterTalk.freshStart = null;
  ctx.window.speechSynthesis = ctx.browserTr = null;
  nodes.updateWarning.hidden = nodes.clearedNote.hidden = true;

  // Truly empty screen + inputs + no phone -> does not fire.
  ctx.autoClearNow();
  assert.equal(nodes.clearedNote.hidden, true);
  assert.equal(endCalls.length, 0);

  nodes.speakToggle.checked = true;
  ctx.autoClearNow();
  assert.equal(nodes.speakToggle.checked, false, "an idle read-aloud choice must expire even before the first message");
  nodes.speakToggle.checked = true;
  ctx.clearScreen();
  assert.equal(nodes.speakToggle.checked, false, "manual Clear also resets read-aloud");
  nodes.clearedNote.hidden = true;
  ctx.window.CounterSignCamera = { on: true };
  let stopped = false;
  ctx.window.CounterTalk.onClear = () => { stopped = true; };
  ctx.autoClearNow();
  assert.equal(stopped, true, "the camera clear hook runs even without a caption");
  ctx.window.CounterSignCamera.on = false;

  // Only ownerInput typed -> clears ownerInput and shows clearedNote.
  nodes.ownerInput.value = "Total is $5";
  ctx.autoClearNow();
  assert.equal(nodes.ownerInput.value, "");
  assert.equal(nodes.clearedNote.hidden, false);

  // Only notes typed -> clears notes and shows clearedNote.
  nodes.clearedNote.hidden = true;
  nodes.notes.value = "Address 123";
  ctx.autoClearNow();
  assert.equal(nodes.notes.value, "");
  assert.equal(nodes.clearedNote.hidden, false);

  // Only phone active -> disconnects with "auto" reason and shows clearedNote.
  nodes.clearedNote.hidden = true;
  phoneActive = true;
  ctx.autoClearNow();
  assert.equal(phoneActive, false);
  assert.deepEqual(endCalls, ["auto"]);
  assert.equal(nodes.clearedNote.hidden, false);

  // Manual clearScreen() disconnects active phone too.
  phoneActive = true;
  ctx.clearScreen();
  assert.equal(phoneActive, false);
  assert.deepEqual(endCalls, ["auto", "manual"]);
  assert.ok(langs.length && langs.every((l) => l === "en"), "the next customer starts in English");
});

test("public wording is consistent: no 'ASL live captions' claim in title, tagline, README or package.json", () => {
  const want = "Live captions and counter texting for Deaf customers";
  assert.doesNotMatch(page, /ASL live captions/);
  assert.doesNotMatch(readme, /ASL live captions/);
  assert.doesNotMatch(pkg.description, /ASL live captions/);
  assert.match(page, new RegExp(`<title>Countersign · ${want}</title>`));
  assert.match(page, new RegExp(`<p class="tagline">${want}</p>`));
  assert.ok(readme.includes(`<b>${want}.</b>`), "README line 3 updated");
  assert.ok(pkg.description.startsWith(want), "package.json description updated");
});

// Changed Dec 13: letters used to be switched off while a hand was in view with whole signs on, which also
// switched off J. Now both run, and src/signs/word-reader.js settles them (tests/word-reading.test.mjs).
test("the letter pipeline always runs next to the word reader, and both keep a sentence open", () => {
  const loopFn = between("function loop() {", "\n}\n");
  const feedIdx = loopFn.indexOf("feedWords(seen, now)");
  const handleIdx = loopFn.indexOf("handleHand(seen, now");
  assert.ok(feedIdx > 0 && handleIdx > feedIdx, "the word reader sees the frame first");
  const handFn = between("function handleHand(seen, now, aspect) {", "\n}\n");
  assert.ok(handFn.indexOf("pipeline.handle(") > 0);
  assert.doesNotMatch(handFn, /pipeline\.reset\(\)/);
  assert.match(handFn, /moving: out\.moving \|\| \(wordsLive\(\) && words\.reader\.moving\)/);
});
