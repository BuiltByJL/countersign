// "Between customers" milestone (picked Dec 11, 2:30 AM):
// 1. a visual cue when a new caption arrives (a Deaf customer can't hear that one came in),
// 2. the screen clears itself after a quiet spell, so the next customer can't read the last one's words,
// 3. the screen stays on while the page is open (Screen Wake Lock), where the browser allows it.
// Static checks of index.html; the behaviour was also checked by hand in a real browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (a, b) => { const i = page.indexOf(a); assert.ok(i >= 0, a); return page.slice(i, page.indexOf(b, i + a.length)); };
const show = () => between("function show(text, from, label, newWord, viaPhone, grows) {", "\n  }\n");

test("new caption cue: a finished caption marks the caption box for 2 seconds, no sound", () => {
  assert.match(show(), /if \(!growing\) cueNewCaption\(\);/);
  const fn = between("function cueNewCaption() {", "\n  }\n");
  assert.match(fn, /display\.classList\.add\("new-caption"\);/);
  assert.match(fn, /setTimeout\(function \(\) \{ display\.classList\.remove\("new-caption"\); \}, 2000\);/);
  assert.doesNotMatch(fn, /speak|Audio|vibrate/);
});

test("the cue is one steady edge, not a flash (WCAG 2.3.1), and reduce-motion turns its fade off", () => {
  // An outline, not a shadow: dark mode sets --shadow-float to "none", and "none, inset ..." is invalid CSS.
  // The text colour, not green: green means "Customer" in dark mode, and the cue is for any speaker.
  assert.match(page, /#display\.new-caption \{ outline: 4px solid var\(--ink\); outline-offset: -12px; \}/);
  assert.doesNotMatch(page, /new-caption[^}]*animation/);
  assert.match(page, /@media \(prefers-reduced-motion: reduce\) \{ \* \{ transition: none !important; \} \}/);
});

test("words added to a sign caption one by one don't re-cue every word", () => {
  // growing = a signed caption getting its next word; only the first word cues.
  assert.match(show(), /var growing = grows && lastFinal && lastFinal\.kind === "signed";/);
});

test("privacy clear: a switch under Sound and help, on by default, 5 minutes", () => {
  assert.match(page, /<label class="check"><input type="checkbox" id="autoClearToggle" checked> Clear the screen after 5 quiet minutes, for the next customer's privacy<\/label>/);
  assert.match(page, /var AUTO_CLEAR_MS = 5 \* 60 \* 1000;/);
  assert.match(page, /var AUTO_CLEAR_KEY = "countersign-autoclear";/);
});

test("privacy clear: any new caption, touch or key press restarts the 5 minutes", () => {
  assert.match(show(), /armAutoClear\(\);/);
  assert.match(page, /\["pointerdown", "keydown", "input"\]\.forEach\(function \(t\) \{ document\.addEventListener\(t, armAutoClear, \{ passive: true \}\); \}\);/);
});

test("privacy clear: does the same as the Clear button, says so, and never fires on an empty screen", () => {
  const fn = between("function autoClearNow() {", "\n  }\n");
  assert.match(fn, /if \(!lastFinal && !history\.firstChild && !message\.textContent && !hasTyped && !hasPhone && !activeMedia && !\$\("speakToggle"\)\.checked\) return;/);
  assert.match(fn, /CounterVisit\.clear\("auto"\);/);
  const clear = between("function clear(reason) {", "\n  }\n");
  assert.match(clear, /clearScreen\(\);[\s\S]+CounterVisit\.reset\(reason\)[\s\S]+note\.hidden = false;/);
  assert.match(between("function pressed() {", "\n  }\n"), /clear\(\);/);
  assert.equal(page.split('id="clearedNote"').length, 2, "one element with this id");
  assert.match(page, /<p id="clearedNote" class="note" role="status" hidden>Cleared this tab after 5 quiet minutes\. Check other tabs\.<\/p>/);
  assert.match(show(), /clearedNote\.hidden = true;/);
});

test("privacy clear: switched off, it never fires; the choice is remembered", () => {
  const arm = between("function armAutoClear() {", "\n  }\n");
  assert.match(arm, /clearTimeout\(autoClearTimer\);/);
  assert.match(arm, /if \(!autoClearToggle\.checked\) return;/);
  assert.match(page, /localStorage\.setItem\(AUTO_CLEAR_KEY, autoClearToggle\.checked \? "on" : "off"\)/);
});

test("screen stays on: asks for a screen wake lock, again after the tab comes back, and fails quietly", () => {
  const fn = between("function keepScreenOn() {", "\n  }\n");
  assert.match(fn, /if \(!\("wakeLock" in navigator\) \|\| document\.visibilityState !== "visible" \|\| wakeLock \|\| asking\) return;/);
  assert.match(fn, /navigator\.wakeLock\.request\("screen"\)/);
  assert.match(fn, /\.catch\(function \(\) \{ asking = false; \/\* not allowed yet: the screen may dim; a touch asks again \*\/ \}\)/);
  assert.match(page, /document\.addEventListener\("visibilitychange", keepScreenOn\);/);
});

// Code review, Dec 11, 2:44 AM: the privacy clear must leave nothing of the last customer behind.
test("clearing also empties the signed sentence and the word-by-word word list", () => {
  const fn = between("window.CounterTalk.onClear = () => {", "\n};\n");
  assert.match(fn, /pipeline\.clear\(\);/);
  assert.match(fn, /applySentence\(sentence\.clear\(\)\);/);
  assert.match(fn, /sentenceEl\.textContent = "";/);
});

test("the 5-minute clear also empties notes, customer and staff typing boxes, and ends a phone link (Clear ends it too)", () => {
  const fn = between("function autoClearNow() {", "\n  }\n");
  assert.match(fn, /CounterVisit\.clear\("auto"\);/);
  const reset = between("CounterVisit.reset = function (reason)", "\n  };");
  assert.match(reset, /window\.CounterTalk\.endPhone\?\.\(reason\)/);
  assert.doesNotMatch(fn, /\.endPhone/, "no phone teardown before the wipe");
  const end = between("window.CounterTalk.endPhone = function (reason) {", "\n    };\n");
  assert.match(end, /if \(!peer && !starting\) return;/);
  assert.match(end, /stop\(true, "clear"\);/);
  assert.match(end, /Phone link ended after 5 quiet minutes, for privacy\./);
  assert.match(end, /Phone link ended for privacy\./);
});

test("a customer still signing keeps the screen from clearing, and typing of any kind counts", () => {
  assert.match(between("function showSigning(text) {", "\n  }\n"), /armAutoClear\(\);/);
  assert.match(page, /\["pointerdown", "keydown", "input"\]\.forEach\(function \(t\) \{ document\.addEventListener\(t, armAutoClear/);
});

test("the cleared note is announced to screen readers, and Clear drops the new-caption edge at once", () => {
  assert.match(page, /<p id="clearedNote" class="note" role="status" hidden>/);
  const fn = between("CounterVisit.reset = function (reason)", "\n  };");
  assert.match(fn, /clearTimeout\(cueTimer\); display\.classList\.remove\("new-caption"\);/);
});

test("screen-on asks once at a time, and asks again on a touch if the first ask was refused", () => {
  const fn = between("function keepScreenOn() {", "\n  }\n");
  assert.match(fn, /\|\| wakeLock \|\| asking\) return;/);
  assert.match(fn, /asking = true;/);
  assert.match(page, /document\.addEventListener\("pointerdown", keepScreenOn, \{ passive: true \}\);/);
});

test("the Clear button also empties the notes and both typing boxes, so nothing typed is left for the next person", () => {
  const early = between("var CounterVisit =", '<script src="src/ui/translator.js">');
  for (const id of ["clearBtn", "clearVisit"]) assert.ok(early.includes(`$("${id}").addEventListener("click", pressed)`));
  assert.match(early, /fields = \["notes", "ownerInput", "customerInput", "teachWord"\]/);
  assert.match(early, /fields\.forEach\(function \(id\) \{ \$\(id\)\.value = "";/);
  assert.match(early, /field\.replaceWith\(field\.cloneNode\(false\)\)/, "drop Undo too");
});
