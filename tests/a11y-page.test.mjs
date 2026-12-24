// Accessibility pass, Dec 11 (WCAG 2.2 AA): screen readers, keyboard focus, language and motion.
// Static checks of index.html. The real-browser checks were done by hand and are not part of these tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (a, b) => { const i = page.indexOf(a); assert.ok(i >= 0, a); return page.slice(i, page.indexOf(b, i + a.length)); };

test("screen readers hear each finished caption once, not every half-word (4.1.3)", () => {
  // The big caption box holds the still-forming words, which change many times a second.
  assert.doesNotMatch(page, /<div id="display"[^>]*aria-live/);
  assert.match(page, /<div id="srLog" class="sr-only" role="log" aria-live="polite"><\/div>/);
  const show = between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n");
  assert.match(show, /announce\(/);
});

test("Clear also empties the screen readers' log, so the next customer can't browse the last one's captions", () => {
  assert.match(between("function clearScreen() {", "\n  }\n"), /srLog\.textContent = "";/);
});

test("the translated line is read out too once it arrives (Spanish or Chinese screen)", () => {
  const fn = between("function updateZh(text, say) {", "\n  }\n");
  assert.match(fn, /if \(say !== "settled"\) \{ announce\("", t, HTML_LANG\[want\]\); return; \}/);
  assert.match(between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n"), /updateZh\(text, grows \? "settled" : true\);/);
});

test("the speaker label keeps the page's voice; only the caption text gets the Chinese tag", () => {
  const fn = between("function announce(label, text, langTag) {", "\n  }\n");
  assert.match(fn, /var span = document\.createElement\("span"\);/);
  assert.match(fn, /if \(langTag\) span\.lang = langTag;/);
});

test("the spoken log keeps only the last few lines", () => {
  const fn = between("function announce(label, text, langTag) {", "\n  }\n");
  assert.match(fn, /while \(srLog\.children\.length > 5\)/);

});

test("Chinese captions are tagged as Chinese; others drop the tag (lang=\"\" would mean 'unknown') (3.1.2)", () => {
  const fn = between("function tagLang(el, text) {", "\n  }\n");
  assert.match(fn, /if \(CJK\.test\(text\)\) el\.lang = "zh-Hans"; else el\.removeAttribute\("lang"\);/);
  assert.match(between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n"), /tagLang\(message, text\);/);
  assert.match(between("function showSigning(text) {", "\n  }\n"), /tagLang\(message, text\);/);
  assert.match(between("function clearScreen() {", "\n  }\n"), /message\.removeAttribute\("lang"\);/);
});

test("after 'Type on my phone', keyboard focus lands on the phone button (2.4.3)", () => {
  const pick = between('if (p.key === "phone") {', "} else if");
  // The pick starts the link, which greys the phone button out while it loads, and a greyed-out
  // button can't take focus (found in the browser). So focus goes to the phone card; Tab goes on from there.
  assert.match(pick, /\$\("phoneCard"\)\.focus\(/);
  assert.match(page, /id="phoneCard"[^>]*tabindex="-1"/);
});

test("the panel that stays on screen never hides the focused button (2.4.11)", () => {
  assert.match(page, /html \{ scroll-padding-top: calc\(var\(--panel\) \+ 80px\); \}/);
});

test("'reduce motion' also stops smooth scrolling", () => {
  assert.doesNotMatch(page, /behavior: "smooth"/);
  assert.match(page, /function scrollBehavior\(\) \{[^}]*prefers-reduced-motion: reduce/);
});

// Review of 78d7806: word-by-word signing must not read the whole translated sentence after each word.
test("the translation is read aloud for finished captions, not for each signed word", () => {
  assert.match(page, /updateZh\(text, grows \? "settled" : true\);/);
  assert.doesNotMatch(page, /updateZh\(text, true\);/);
});

// Review, 2:26 AM: in word-by-word mode the caption only ever grows, so the translation was never
// read. Now it is read once, after the caption has stopped growing for 2 seconds.
function zhHarness() {
  const src = between("function updateZh(text, say) {", "\n  }\n") + "\n  }";
  const timers = []; const said = [];
  const env = {
    zhEl: { textContent: "", lang: "" }, message: { textContent: "" }, lang: "es",
    HTML_LANG: { en: "en", es: "es", zh: "zh-Hans" }, NONE: { es: "(sin traducción)", zh: "（无翻译）" },
    translate: (t) => Promise.resolve("ES:" + t), showHelp: () => {},
    announce: (who, t) => said.push(t), window: { CounterTalk: {} },
    setTimeout: (fn, ms) => { timers.push({ fn, ms, on: true }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].on = false; },
  };
  const names = Object.keys(env);
  const make = new Function(...names, "var zhSayTimer = null; var SETTLE_MS = 2000;\n" + src + "\nreturn updateZh;");
  const updateZh = make(...names.map((k) => env[k]));
  const run = (text, say) => { env.message.textContent = text; updateZh(text, say); return new Promise((r) => setImmediate(r)); };
  const fire = () => timers.filter((t) => t.on).forEach((t) => { t.on = false; t.fn(); });
  return { run, fire, said, timers };
}

test("word by word: the translation is read once, after the caption stops growing", async () => {
  const h = zhHarness();
  await h.run("COFFEE", "settled");
  await h.run("COFFEE MEDIUM", "settled");
  assert.deepEqual(h.said, [], "nothing read while words are still coming");
  assert.equal(h.timers.filter((t) => t.on).length, 1, "only the newest caption is waiting");
  assert.equal(h.timers.find((t) => t.on).ms, 2000);
  h.fire();
  assert.deepEqual(h.said, ["ES:COFFEE MEDIUM"]);
});

test("a new caption cancels a translation still waiting to be read", async () => {
  const h = zhHarness();
  await h.run("COFFEE", "settled");
  await h.run("Total is $3.50", true);
  assert.deepEqual(h.said, ["ES:Total is $3.50"], "the finished caption is read at once");
  h.fire();
  assert.deepEqual(h.said, ["ES:Total is $3.50"], "the old word-by-word caption is not read later");
});
