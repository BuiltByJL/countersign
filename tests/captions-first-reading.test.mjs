// Captions first, reading help (Dec 11 accessibility pass; Claude's picks, all limited to this optional
// layout so the default screen is unchanged): the last two captions stay on screen, the still-forming
// words are bigger and darker, and the caption itself says when captions have stopped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (a, b) => { const i = page.indexOf(a); assert.ok(i >= 0, a); return page.slice(i, page.indexOf(b, i + a.length)); };

test("the two captions before the newest stay on screen, smaller, in Captions first only", () => {
  assert.match(page, /<div id="earlier" aria-hidden="true"><\/div>\s*<div id="who">/);
  assert.match(page, /#earlier \{ display: none; \}/);
  assert.match(page, /body\.captions-first #earlier:not\(:empty\) \{ display: block;[^}]*color: var\(--ink-2\)/);
  assert.match(between("function keepEarlier(", "\n  }\n"), /while \(earlier\.children\.length > 2\)/);
});

// Review fixes (Dec 11, 2:09 AM): the last FINISHED caption is what moves up, never a half-signed one.
test("the caption before a signed sentence moves up as soon as signing starts (sentence mode)", () => {
  const sig = between("function showSigning(text) {", "\n  }\n");
  assert.match(sig, /if \(lastKind !== "signing"\) keepLastFinal\(\);/);
  assert.match(between("function keepLastFinal()", "\n  }\n"), /if \(lastFinal && !lastFinal\.kept\)/);
});

test("word-by-word signing grows one caption: no half-spelled copies above it, one announcement per new word", () => {
  for (const at of ['sentenceEl.textContent = pipeline.text();\n    window.CounterTalk.show(sentenceEl.textContent, "customer", "signed", out.emitted.label, false, true);',
                    'sentenceEl.textContent = pipeline.text();\n    window.CounterTalk.show(sentenceEl.textContent, "customer", "signed", emitted.label, false, true);'])
    assert.ok(page.includes(at), at);
  const show = between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n");
  assert.match(show, /var growing = grows && lastFinal && lastFinal\.kind === "signed";/);
  assert.match(show, /announce\(who\.textContent, grows && newWord \? newWord : text/);
});

test("tapping the same phrase twice does not copy it above itself", () => {
  const show = between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n");
  assert.match(show, /var same = lastFinal && lastFinal\.text === text && lastFinal\.kind === lastKind;/);
});

test("each earlier line keeps its speaker's colour bar; notes get a neutral one", () => {
  assert.match(between("function keepEarlier(", "\n  }\n"), /p\.className = kind === "owner" \? "by-owner" : kind === "note" \? "by-other" : "by-customer";/);
  assert.match(page, /#earlier p\.by-owner \{ border-left: 3px solid var\(--owner\);/);
  assert.match(page, /#earlier p\.by-customer \{ border-left: 3px solid var\(--customer\);/);
  assert.match(page, /#earlier p\.by-other \{ border-left: 3px solid var\(--ink-3\);/);
});

test("Clear empties the earlier lines too", () => {
  const clear = between("function clearScreen() {", "\n  }\n");
  assert.match(clear, /earlier\.textContent = "";/);
  assert.match(clear, /lastFinal = null;/);
});

test("still-forming words are bigger and darker in Captions first (0.7 size, 7:1 grey)", () => {
  assert.match(page, /body\.captions-first #interim \{ font-size: calc\(var\(--msg-size\) \* 0\.7\); color: var\(--ink-2\); \}/);
});

test("the big caption says when captions stopped, or that this browser has none", () => {
  assert.match(page, /<div id="capStopped" hidden><\/div>/);
  assert.match(page, /body\.captions-first #capStopped:not\(\[hidden\]\) \{ display: block;/);
  const offer = between("function offerTyping(", "\n  }\n");
  assert.match(offer, /capStopped\.textContent = note \|\| "Captions stopped\.";/);
  assert.match(between("if (!SR) {", "} else {"), /offerTyping\("No live captions in this browser\."\)/);
  assert.match(between("function startListening() {", "\n  }"), /\$\("capStopped"\)\.hidden = true/);
});
