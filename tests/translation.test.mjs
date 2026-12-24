// A typed sentence must never stay on "…" (seen Dec 22 with Spanish on). These run the page's own
// translation code with a pretend browser translator and hand-moved clocks: nothing is downloaded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const helper = await readFile(new URL("../src/ui/translator.js", import.meta.url), "utf8").catch(() => "");   // none before the fix
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
const oops = (name) => Object.assign(new Error(name), { name });
const later = () => { const p = {}; p.promise = new Promise((yes, no) => { p.yes = yes; p.no = no; }); return p; };
const NO_ES = /^Esta frase no tiene traducción/, NO_ZH = /^这句话没有中文翻译/;

class El {
  constructor() { this.own = ""; this.kids = []; this.on = {}; this.hidden = false; this.lang = ""; this.focused = 0; }
  get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); }
  set textContent(t) { this.own = String(t); this.kids = []; }
  appendChild(k) { this.kids.push(k); return k; }
  setAttribute(k, v) { this[k] = v; }
  removeAttribute(k) { delete this[k]; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  click() { (this.on.click || []).forEach((f) => f()); }
  focus() { this.focused++; }
}
// api: the pretend window.Translator, or nothing for a browser without one.
function boot(api) {
  const from = page.indexOf("  var NONE = {"), to = page.indexOf("  var LABELS = {");
  assert.ok(from > 0 && to > from);
  const els = {}, said = [], timers = []; let now = 0;
  const win = { CounterTalk: {} };
  if (api) win.Translator = api;
  const box = { window: win, els, said, $: (id) => (els[id] ||= new El()), message: new El(), AbortController,
    document: { createElement: () => new El() }, announce: (who, t) => said.push(t),
    setTimeout: (f, ms) => { const t = { f, at: now + ms }; timers.push(t); return t; },
    clearTimeout: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); } };
  vm.runInNewContext(helper + '\nvar DICT = { es: { "hello": "Hola" }, zh: { "hello": "你好" } };\n' + page.slice(from, to) +
    '\nthis.go = function (l, text) { lang = l; message.textContent = text; updateZh(text, true); };\nthis.wipe = function () { message.textContent = ""; zhEl.textContent = ""; };', box);
  return { said, els, go: async (l, t) => { box.go(l, t); await settle(); }, wipe: box.wipe,
    run: async (ms) => { const end = now + ms; for (;;) { const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers.splice(timers.indexOf(t), 1); now = t.at; t.f(); await settle(); } now = end; await settle(); },
    line: () => els.zh.textContent, note: () => els.zhHelp?.hidden || !els.zh.textContent /* the CSS rule */ ? "" : els.zhNote?.textContent || "",
    button: () => els.zhHelp && !els.zhHelp.hidden && els.zhGet && !els.zhGet.hidden ? els.zhGet.textContent : "",
    tap: async () => { els.zhGet.click(); await settle(); } };
}
// state: what availability() says. make/say: what create() and translate() give back.
function pretend({ state = "available", make, say = (t) => Promise.resolve("ES:" + t) } = {}) {
  const api = { asked: [], created: [], said: [], progress: null,
    availability: (o) => { api.asked.push(o); return typeof state === "function" ? state(o) : Promise.resolve(state); },
    create: (o) => { api.created.push(o); if (o.monitor) o.monitor({ addEventListener: (t, f) => { if (t === "downloadprogress") api.progress = f; } });
      return make ? make(o) : Promise.resolve(api.translator()); },
    translator: () => ({ translate: (t, o) => { api.said.push(t); return say(t, o); }, destroy() {} }) };
  return api;
}

test("no translator in the browser: says so in their language, no button that can't work", async () => {
  for (const [l, no] of [["es", NO_ES], ["zh", NO_ZH]]) {
    const p = boot(); await p.go(l, "The clerk is back at two");
    assert.match(p.line(), no); assert.equal(p.button(), "");
  }
});

test("the browser can't do this language: the same plain words", async () => {
  const api = pretend({ state: "unavailable" }), p = boot(api);
  await p.go("es", "The clerk is back at two");
  assert.match(p.line(), NO_ES); assert.equal(p.button(), ""); assert.equal(api.created.length, 0);
});

test("not downloaded yet: nothing is fetched until someone taps, and the size is not made up", async () => {
  for (const state of ["downloadable", "downloading", null]) {
    const api = pretend({ state }), p = boot(api);
    await p.go("es", "The clerk is back at two");
    assert.equal(api.created.length, 0, "no download by itself");
    assert.match(p.line(), NO_ES); assert.match(p.button(), /español/);
    assert.match(p.note(), /no dice el tamaño/); assert.doesNotMatch(p.note(), /\d/);
    await p.tap();
    assert.equal(api.created.length, 1);
    assert.equal(p.line(), "ES:The clerk is back at two");
    assert.deepEqual(p.said, ["ES:The clerk is back at two"], "read out once");
  }
});

test("downloading: the line says so with the percent, then the translation takes its place", async () => {
  const wait = later(), api = pretend({ state: "downloadable", make: () => wait.promise }), p = boot(api);
  await p.go("es", "The clerk is back at two"); await p.tap();
  assert.match(p.line(), NO_ES); assert.match(p.note(), /Descargando/); assert.equal(p.button(), "", "no second download");
  api.progress({ loaded: 0.4 }); assert.match(p.note(), /40 ?%/);
  await p.go("es", "Bring the blue form"); assert.match(p.line(), NO_ES); assert.match(p.note(), /40 ?%/);
  assert.equal(api.created.length, 1);
  wait.yes(api.translator()); await settle();
  assert.equal(p.line(), "ES:Bring the blue form"); assert.deepEqual(api.said, ["Bring the blue form"]);
});

test("a download that stops moving is given up, and can be tried again", async () => {
  const api = pretend({ state: "downloadable", make: () => new Promise(() => {}) }), p = boot(api);
  await p.go("es", "The clerk is back at two"); await p.tap();
  await p.run(50000); api.progress({ loaded: 0.2 }); await p.run(50000); assert.match(p.note(), /Descargando/, "still moving");
  await p.run(20000); assert.match(p.line(), NO_ES); assert.doesNotMatch(p.note(), /Descargando/); assert.match(p.button(), /español/);
  assert.equal(api.created[0].signal.aborted, true);
});

test("refused: every kind of no ends in plain words, never in '…'", async () => {
  for (const name of ["NotAllowedError", "NetworkError", "OperationError", "NotSupportedError", "InvalidStateError"]) {
    const p = boot(pretend({ state: "downloadable", make: () => Promise.reject(oops(name)) }));
    await p.go("es", "The clerk is back at two"); await p.tap();
    assert.match(p.line(), NO_ES, name); assert.doesNotMatch(p.note(), /Descargando/);
    assert.equal(p.button() !== "", name !== "NotSupportedError", name);
  }
  const wants = boot(pretend({ make: () => Promise.reject(oops("NotAllowedError")) }));
  await wants.go("es", "The clerk is back at two"); assert.match(wants.button(), /español/, "it wants a tap: offer one");
  const thrown = boot(pretend({ make: () => { throw oops("NotAllowedError"); } }));
  await thrown.go("es", "The clerk is back at two"); assert.match(thrown.line(), NO_ES);
  const asking = boot(pretend({ state: () => Promise.reject(oops("InvalidStateError")) }));
  await asking.go("es", "The clerk is back at two"); assert.match(asking.line(), NO_ES);
  const filtered = boot(pretend({ say: () => Promise.reject(oops("NotReadableError")) }));
  await filtered.go("es", "The clerk is back at two"); assert.match(filtered.line(), NO_ES);
  const blank = boot(pretend({ say: () => Promise.resolve("  ") }));
  await blank.go("es", "The clerk is back at two"); assert.match(blank.line(), NO_ES);
});

test("too slow: after a short wait the page says there is none, and a late translation still replaces it", async () => {
  const wait = later(), p = boot(pretend({ say: () => wait.promise }));
  await p.go("es", "The clerk is back at two"); assert.equal(p.line(), "…");
  await p.run(3000); assert.match(p.line(), NO_ES);
  wait.yes("El empleado vuelve a las dos"); await settle();
  assert.equal(p.line(), "El empleado vuelve a las dos"); assert.deepEqual(p.said, ["El empleado vuelve a las dos"]);
  for (const api of [pretend({ state: () => new Promise(() => {}) }), pretend({ make: () => new Promise(() => {}) })]) {
    const q = boot(api); await q.go("es", "The clerk is back at two"); await q.run(3000); assert.match(q.line(), NO_ES);
  }
});

test("language changed or a new message while waiting: the old answer never lands on the new one", async () => {
  const first = later(), stops = [];
  const api = pretend({ say: (t, o) => { stops.push(o?.signal); return t === "Old" ? first.promise : Promise.resolve("T:" + t); } }), p = boot(api);
  await p.go("es", "Old"); await p.go("es", "New one"); assert.equal(stops[0]?.aborted, true, "the old one is told to stop");
  first.yes("VIEJO"); await settle(); await p.run(5000);
  assert.equal(p.line(), "T:New one"); assert.deepEqual(p.said, ["T:New one"]);
  const slow = later(), q = boot(pretend({ make: (o) => o.targetLanguage === "es" ? slow.promise : Promise.resolve({ translate: () => Promise.resolve("中文") }) }));
  await q.go("es", "Same words"); await q.go("zh", "Same words"); slow.yes({ translate: () => Promise.resolve("ESPAÑOL") });
  await settle(); await q.run(5000); assert.equal(q.line(), "中文");
  await q.go("en", "Same words"); assert.equal(q.line(), ""); assert.equal(q.note(), "");
});

test("the same words shown twice: one translation, read once, and no 'no translation' in between", async () => {
  const wait = [later(), later()]; let n = 0;
  const p = boot(pretend({ say: () => wait[n++].promise }));
  await p.go("es", "Same words"); await p.go("es", "Same words"); assert.equal(p.line(), "…");
  wait[0].yes("UNO"); await settle(); assert.equal(p.line(), "…");
  wait[1].yes("DOS"); await settle(); assert.equal(p.line(), "DOS"); assert.deepEqual(p.said, ["DOS"]);
});

test("a browser slow to get ready is asked once, not once per caption", async () => {
  const wait = later(), api = pretend({ make: () => wait.promise }), p = boot(api);
  await p.go("es", "First words"); await p.go("es", "Second words"); assert.equal(api.created.length, 1);
  wait.yes(api.translator()); await settle(); assert.equal(p.line(), "ES:Second words"); assert.deepEqual(api.said, ["Second words"]);
});

test("a cleared screen stays clear when an answer or a download lands afterwards", async () => {
  const wait = later(), api = pretend({ state: "downloadable", make: () => wait.promise }), p = boot(api);
  await p.go("es", "Private words"); await p.tap(); p.wipe(); wait.yes(api.translator()); await settle();
  assert.equal(p.line(), ""); assert.deepEqual(p.said, []); assert.deepEqual(api.said, [], "cleared words are not translated either");
  assert.match(page, /\.stage:has\(#zh:empty\) #zhHelp \{ display: none; \}/);
});

test("the page says which translations are the browser's, and that nobody checked them", async () => {
  const p = boot(pretend());
  await p.go("es", "The clerk is back at two"); assert.match(p.note(), /navegador.*Nadie la ha revisado.*browser.*Nobody has checked/);
  await p.go("es", "Hello"); assert.equal(p.line(), "Hola"); assert.equal(p.note(), "", "a built-in phrase is not the browser's");
  await p.go("zh", "The clerk is back at two"); assert.match(p.note(), /浏览器.*没有人检查过/);
});

test("Mandarin speech on a Spanish screen is not fed to an English-to-Spanish translator", async () => {
  const api = pretend(), p = boot(api);
  await p.go("es", "请稍等"); assert.match(p.line(), NO_ES); assert.equal(api.said.length, 0); assert.equal(p.button(), "");
});

test("the small print sits under the caption box: inside it, the office page shrank the English to 17 px", () => {
  const box = page.slice(page.indexOf('<div id="display">'), page.indexOf('<div id="srLog"'));
  assert.ok(box.indexOf('<div id="zhHelp"') > box.indexOf('id="capStopped"'));
  assert.match(box, /id="capStopped" hidden><\/div>\s*<\/div>\s*<div id="zhHelp"/);
});

test("the new file is saved for offline use, and words never go to an outside service", async () => {
  assert.match(page, /<script src="src\/ui\/translator\.js"><\/script>/); assert.match(sw, /"src\/ui\/translator\.js"/);
  assert.ok(helper);
  assert.doesNotMatch(helper, /fetch\(|https?:|XMLHttpRequest|sendBeacon|localStorage/);
});
