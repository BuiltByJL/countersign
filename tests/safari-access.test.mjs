// Safari, screen reader, keyboard, zoom and phone-line checks (Dec 23). Each one failed in a real
// browser first (Safari's engine, or two separate browsers) before the page was changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import crypto from "node:crypto";
import vm from "node:vm";
import "../src/ui/places.js";
import { mountTryIt } from "../src/ui/try-it.js";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (a, b) => { const i = page.indexOf(a); assert.ok(i >= 0, a); return page.slice(i, page.indexOf(b, i + a.length)); };
const tick = () => new Promise((r) => setImmediate(r));

// ---------- the phone link, with hand-moved clocks and a pretend line ----------
class El {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase(); this.children = []; this.on = {}; this.own = ""; this.hidden = false; this.disabled = false;
    this.value = ""; this.className = ""; this.dataset = {}; this.style = {}; this.parent = null; this.focused = 0;
    this.classList = { add: (c) => { this.className += " " + c; } };
  }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(""); }
  set textContent(t) { this.own = String(t); this.children = []; }
  get lastChild() { return this.children.at(-1) || (this.tail ||= new El()); }
  get lastElementChild() { return this.children.at(-1); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  fire(t) { (this.on[t] || []).forEach((f) => f({ preventDefault() {}, target: this })); }
  click() { this.fire("click"); }
  focus() { this.focused++; }
}
function line() {
  const h = {};
  return { open: false, sent: [], on(e, f) { (h[e] ||= []).push(f); }, emit(e, ...a) { (h[e] || []).forEach((f) => f(...a)); },
    send(m) { this.sent.push({ ...m }); }, close() { if (this.shut) return; this.shut = true; this.open = false; this.emit("close"); },
    msgs() { return this.sent.filter((m) => m.t === "msg"); } };
}
function boot({ hash = "", search = "" } = {}) {
  const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("Text from a phone ----------"));
  const els = {}, peers = [], shown = [], win = {}, timers = []; let now = 0, reloads = 0;
  const add = (f, ms, every) => { const t = { f, at: now + ms, every }; timers.push(t); return t; };
  const drop = (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
  const box = {
    crypto: crypto.webcrypto, console: { warn() {} }, URL, URLSearchParams,
    location: { protocol: "https:", href: "https://x.example/" + search + hash, hash, search, reload() { reloads++; } },
    setTimeout: (f, ms) => add(f, ms), clearTimeout: drop, setInterval: (f, ms) => add(f, ms, ms), clearInterval: drop,
    addEventListener: (t, f) => { (win[t] ||= []).push(f); }, CounterPlaces: globalThis.CounterPlaces,
    document: { getElementById: (id) => (els[id] ||= new El()), createElement: (t) => new El(t), body: new El("body"),
      head: { appendChild(s) { queueMicrotask(() => s.onload && s.onload()); } } },
    CounterTalk: { show: (text, from) => shown.push(from + ": " + text), customerPhrases: [] },
    qrcode: () => ({ addData() {}, make() {}, createSvgTag: () => "<svg/>" }),
    Peer: class { constructor(id) { this.id = id; this.h = {}; peers.push(this); } on(e, f) { (this.h[e] ||= []).push(f); }
      emit(e, ...a) { (this.h[e] || []).forEach((f) => f(...a)); } destroy() { this.destroyed = true; } connect(id) { this.to = id; return (this.conn = line()); } }
  };
  box.window = box;
  vm.runInNewContext(script, box);
  const run = (ms) => { const end = now + ms; for (;;) { const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; now = t.at; if (t.every) t.at += t.every; else drop(t); t.f(); } now = end; };
  return { els, peers, shown, run, box, hashTo(h) { box.location.hash = h; (win.hashchange || []).forEach((f) => f()); }, reloads: () => reloads,
    lines: () => els.pMsgs.children.map((c) => c.textContent), phone: box.document.body.className.includes("phone-mode") };
}
const CODE = "#join=countersign-0123456789ab";
async function phone({ hello = { t: "hello", ack: true }, open = true } = {}) {
  const p = boot({ hash: CODE }); await tick(); p.peers[0].emit("open"); p.conn = p.peers[0].conn;
  if (open) { p.conn.open = true; p.conn.emit("open"); p.conn.emit("data", hello); }
  p.type = (t) => { p.els.pInput.value = t; p.els.pForm.fire("submit"); };
  return p;
}
async function counter() {
  const c = boot(); c.els.phoneBtn = c.els.phoneBtn || new El(); c.els.phoneBtn.click(); await tick();
  c.peer = c.peers[0]; c.peer.emit("open"); c.conn = line(); c.peer.emit("connection", c.conn); c.conn.open = true; c.conn.emit("open");
  return c;
}

test("phone: typed words stay in the box when they could not be sent", async () => {
  const p = await phone({ open: false });
  p.type("I need the parking form");
  assert.equal(p.els.pInput.value, "I need the parking form");
  assert.match(p.lines().at(-1), /wasn't sent/);
  p.conn.open = true; p.conn.emit("open"); p.type("I need the parking form");
  assert.equal(p.els.pInput.value, "", "sent: the box empties as before");
  assert.equal(p.conn.msgs()[0].text, "I need the parking form");
});

test("phone: a message nobody received says so, and the note goes away once it arrives", async () => {
  const p = await phone();
  p.type("Hello?");
  const id = p.conn.msgs()[0].id;
  assert.ok(id, "each message has a number the counter can answer");
  assert.doesNotMatch(p.lines().at(-1), /delivered/i);
  p.run(7000);
  assert.match(p.lines().join("|"), /Hello\?Not delivered yet/);
  p.conn.emit("data", { t: "got", id });
  assert.doesNotMatch(p.lines().join("|"), /not delivered/i);
  p.type("Second"); p.conn.emit("data", { t: "got", id: p.conn.msgs()[1].id }); p.run(7000);
  assert.doesNotMatch(p.lines().join("|"), /SecondNot delivered/);
  p.type("Third"); p.conn.close();
  assert.match(p.lines().join("|"), /ThirdNot delivered/);
});

test("phone: with an older counter page that never answers, no false warnings", async () => {
  const p = await phone({ hello: { t: "hello" } });
  p.type("Hello"); p.run(60000);
  assert.doesNotMatch(p.lines().join("|"), /delivered|No answer/);
  assert.equal(p.els.pState.textContent, "connected");
});

test("phone: when the counter goes silent the phone stops saying connected, then recovers", async () => {
  const p = await phone();
  for (let i = 0; i < 10; i++) { p.conn.emit("data", { t: "ping" }); p.run(2000); }
  assert.equal(p.els.pState.textContent, "connected");
  p.run(12000);
  assert.equal(p.els.pState.textContent, "no answer");
  assert.match(p.lines().at(-1), /No answer from the counter/);
  p.conn.emit("data", { t: "ping" });
  assert.equal(p.els.pState.textContent, "connected");
  p.run(12000); p.conn.close();
  assert.match(p.lines().at(-1), /Lost the connection/, "a dropped line is not 'the counter ended the chat'");
});

test("both sides send their first signal at once, so a line that drops right after joining is noticed", async () => {
  const p = await phone(), c = await counter();
  assert.ok(p.conn.sent.some((m) => m.t === "ping")); assert.ok(c.conn.sent.some((m) => m.t === "ping"));
});

test("phone: a chat staff ended still says the counter ended it", async () => {
  const p = await phone(); p.conn.emit("data", { t: "ping" }); p.conn.close();
  assert.match(p.lines().at(-1), /The counter ended this chat, so the next customer can't read it/);
});

test("phone: losing only the finder service does not break a chat that works", async () => {
  const p = await phone(); const before = p.lines().length;
  p.peers[0].emit("error", { type: "network" });
  assert.equal(p.els.pState.textContent, "connected"); assert.equal(p.lines().length, before);
});

test("phone: 'Connecting' does not last forever", async () => {
  const p = await phone({ open: false }); p.run(16000);
  assert.match(p.lines().at(-1), /Still trying/);
  p.conn.emit("error", { type: "negotiation-failed" });
  assert.equal(p.els.pState.textContent, "not connected"); assert.match(p.lines().at(-1), /Couldn't connect/);
});

test("phone: a cut-off or damaged code opens the phone page and says so, never the staff screen", async () => {
  for (const hash of ["#join=count", "#join=", "#join=a b"]) {
    const p = boot({ hash }); await tick();
    assert.ok(p.phone, hash); assert.equal(p.peers.length, 0); assert.match(p.lines().at(-1), /code isn't complete/);
    p.els.pInput.value = "words"; p.els.pForm.fire("submit"); assert.equal(p.els.pInput.value, "words");
  }
  const caps = boot({ hash: "#join=Countersign-0123456789AB" }); await tick(); caps.peers[0].emit("open");
  assert.equal(caps.peers[0].to, "countersign-0123456789ab");
  assert.ok(!boot({ hash: "#history" }).phone && !boot().phone);
});

test("opening a new code in a tab that is already open loads it", async () => {
  const p = await phone(); p.hashTo("#join=countersign-ffffffffffff"); assert.equal(p.reloads(), 1);
  const c = boot(); c.hashTo("#join=countersign-ffffffffffff"); assert.equal(c.reloads(), 1);
  c.hashTo("#more"); assert.equal(c.reloads(), 1);
});

test("counter: answers each phone message, and shows it once", async () => {
  const c = await counter(); c.conn.emit("data", { t: "msg", text: "Hi", id: 7 });
  assert.deepEqual(c.shown, ["customer: Hi"]);
  assert.ok(c.conn.sent.some((m) => m.t === "got" && m.id === 7));
  assert.ok(c.conn.sent.some((m) => m.t === "hello" && m.ack === true));
});

test("counter: a phone that stops answering is not shown as connected, and the link is kept", async () => {
  const c = await counter(); c.conn.emit("data", { t: "ping" }); c.run(12000);
  assert.equal(c.els.phoneState.textContent, "no answer");
  assert.match(c.els.phoneStatus.textContent, /isn't answering/); assert.ok(!c.peer.destroyed);
  c.conn.emit("data", { t: "ping" });
  assert.equal(c.els.phoneState.textContent, "1 phone"); assert.match(c.els.phoneStatus.textContent, /Phone connected/);
});

test("counter: an older phone page that sends no signals is left alone", async () => {
  const c = await counter(); c.run(60000); assert.equal(c.els.phoneState.textContent, "1 phone");
});

test("counter: losing the finder service keeps a live chat, but still ends a link nobody joined", async () => {
  const c = await counter(); c.peer.emit("error", { type: "network" });
  assert.ok(!c.peer.destroyed); assert.equal(c.els.phoneState.textContent, "1 phone");
  c.conn.close(); assert.ok(c.peer.destroyed);
  const w = boot(); w.els.phoneBtn = w.els.phoneBtn || new El(); w.els.phoneBtn.click(); await tick(); w.peers[0].emit("open");
  w.peers[0].emit("error", { type: "network" }); assert.ok(w.peers[0].destroyed);
});

// ---------- the second language on the phone (fault 6) ----------
test("counter: the Spanish line goes only to a phone that was sent the English one", async () => {
  const c = await counter(), talk = c.box.CounterTalk;
  talk.relaySecond("Before it joined", "Antes", "es");
  assert.ok(!c.conn.sent.some((m) => m.t === "second"), "a message from before stays off the phone");
  talk.relay("Yes", "owner"); talk.relaySecond("Yes", "Sí", "es");
  assert.deepEqual(c.conn.sent.at(-1), { t: "second", text: "Yes", second: "Sí", lang: "es" });
});

test("phone: the Spanish line sits under its own message, once, and never under another", async () => {
  const p = await phone();
  p.conn.emit("data", { t: "msg", from: "owner", text: "Yes" });
  p.conn.emit("data", { t: "second", text: "Yes", second: "Sí", lang: "es" });
  p.conn.emit("data", { t: "second", text: "Yes", second: "Sí", lang: "es" });
  assert.equal(p.lines().at(-1), "StaffYesSíSin revisar. Not checked.");
  p.conn.emit("data", { t: "msg", from: "owner", text: "No" });
  p.conn.emit("data", { t: "second", text: "Yes", second: "Sí", lang: "es" });
  assert.equal(p.lines().at(-1), "StaffNo");
});

// ---------- language marks (WCAG 3.1.2) ----------
test("Chinese texts on the phone page and in the conversation list are marked as Chinese", async () => {
  const p = await phone(); p.conn.emit("data", { t: "msg", from: "owner", text: "请坐" }); p.type("谢谢"); p.type("Thanks");
  const find = (e, t) => e.children.flatMap((c) => (c.own === t && c.lang ? [c.lang] : find(c, t)));
  assert.deepEqual([find(p.els.pMsgs, "请坐"), find(p.els.pMsgs, "谢谢"), find(p.els.pMsgs, "Thanks")], [["zh-Hans"], ["zh-Hans"], []]);
  assert.match(between("function addHistory(text, from) {", "\n  }\n"), /tagLang\(words, text\);/);
});

test("the speaker label is marked with its own language, on screen and in what screen readers hear", () => {
  const block = between("function tagLabel() {", "\n  }\n") + "\n  }\n" + between("function announce(label, text, langTag) {", "\n  }\n") + "\n  }\n";
  const run = (lang) => {
    const who = { removeAttribute() { this.lang = undefined; } }, srLog = new El();
    vm.runInNewContext(block + `tagLabel(); announce("El personal dice:", "Yes", "");`, { who, srLog, lang, HTML_LANG: { es: "es", zh: "zh-Hans" }, document: { createElement: (t) => new El(t), createTextNode: (t) => Object.assign(new El(), { own: t }) } });
    const [label, text] = srLog.children[0].children; return [who.lang, label.lang, text.lang, srLog.textContent];
  };
  assert.deepEqual(run("es"), ["es", "es", undefined, "El personal dice: Yes"]);
  assert.deepEqual(run("zh").slice(0, 2), ["zh-Hans", "zh-Hans"]);
  assert.deepEqual(run("en").slice(0, 2), [undefined, undefined]);
  for (const fn of ["function show(text, from, label, newWord, viaPhone, grows) {", "function showSigning(text) {", "function setLang(l) {"]) assert.match(between(fn, "\n  }\n"), /tagLabel\(\);/, fn);
  assert.match(between("function clearScreen() {", "\n  }\n"), /who\.removeAttribute\("lang"\);/);
});

test("the demo marks its translated lines, and half-said speech is not read out word by word", async () => {
  const src = await readFile(new URL("../src/ui/try-it.js", import.meta.url), "utf8");
  assert.equal(typeof mountTryIt, "function");
  assert.match(src, /other\.lang = /); assert.match(src, /who\.lang = /);
  const speak = src.slice(src.indexOf("function speakWords"), src.indexOf("function advance"));
  assert.match(speak, /caption\.setAttribute\("aria-live", "off"\)/);
  assert.match(src.slice(src.indexOf("function render("), src.indexOf("function speakWords")), /caption\.setAttribute\("aria-live", "polite"\)/);
});

// ---------- screen reader, captions, zoom ----------
test("decorative drawings are hidden from screen readers, and the QR code has a role to carry its name", () => {
  const body = page.slice(page.indexOf("<body>"), page.indexOf('<script src="src/ui/places.js">'));
  for (const [tag] of body.matchAll(/<svg[^>]*>/g)) {
    const at = body.indexOf(tag);
    assert.ok(/aria-hidden="true"/.test(tag) || /aria-hidden="true">\s*$/.test(body.slice(Math.max(0, at - 60), at)), tag);
  }
  assert.match(page, /<div id="qr" role="img" aria-label="QR code/);
});

test("live captions that never start say what to do instead of 'Starting' forever (seen in Safari's engine)", () => {
  const start = between("function startListening() {", "\n  }\n");
  assert.match(start, /waitTimer = setTimeout\(/); assert.match(start, /Still waiting for the microphone/); assert.match(start, /offerTyping\(/);
  assert.match(between("function resetListening() {", "\n  }\n"), /clearTimeout\(waitTimer\)/);
  assert.match(between("rec.onstart = function () {", "};"), /clearTimeout\(waitTimer\)[\s\S]*typeInstead[\s\S]*hidden = true/);
  assert.match(page, /"service-not-allowed"\) \{\s*status\.textContent = "[^"]*Siri or Dictation/);
});

test("very narrow windows (a phone zoomed to 200%) have their own rules so nothing runs off the side", () => {
  assert.match(page, /@media \(max-width: 300px\) \{/);
});

test("'reduce motion' also stops the speaker stripe's fade (it is drawn with ::before)", () => {
  assert.match(page, /prefers-reduced-motion: reduce\) \{ \*::before, \*::after \{ transition: none !important; \} \}/);
});
