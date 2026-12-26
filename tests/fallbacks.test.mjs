// When captions or the phone link fail, the page points staff to typing at once (the "Captions first"
// plan picked Dec 11). Static checks of index.html: this code runs in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (a, b) => { const i = page.indexOf(a), j = page.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, a); return page.slice(i, j); };

test("a hidden Type instead button sits under the caption status", () => {
  assert.match(page, /<p id="speechStatus"[^>]*><\/p>\s*<button id="typeInstead"[^>]*hidden[^>]*>Type instead<\/button>/);
});

test("it shows when the browser has no captions, and when captions stop with an error", () => {
  assert.match(between("if (!SR) {", "} else {"), /offerTyping\(/);
  const onerror = between("rec.onerror = function (e) {", "rec.onend");
  const retry = onerror.indexOf("Trying again"), offer = onerror.indexOf("offerTyping()");
  assert.ok(offer > retry, "not while it is still retrying by itself");
});

test("it hides again when captions start, and tapping it goes to the staff typing box", () => {
  assert.match(between("function startListening() {", "\n  }"), /\$\("typeInstead"\)\.hidden = true/);
  assert.match(page, /\$\("typeInstead"\)\.addEventListener\("click"[\s\S]{0,200}ownerInput[\s\S]{0,420}focus\(\)/);
});

test("a phone code that takes over 10 seconds gets a plain message with another way to talk", () => {
  const start = between("function start() {", "function stop(keepStatus, action)");
  assert.match(start, /setTimeout\([\s\S]{0,300}Still getting a code ready[\s\S]{0,400}, 10000\)/);
  assert.match(start, /clearTimeout\(slow\)/);
  assert.match(between("function stop(keepStatus, action) {", "\n    }"), /clearTimeout\(slow\)/);
});

test("phone link errors are plain words, not error codes", () => {
  assert.doesNotMatch(page, /status\.textContent = "Phone link problem \(" \+ /);
  assert.match(page, /The phone link stopped working\. Check the internet and try again, or type here instead\./);
});

// Second review (Dec 11).
test("every caption message that says 'type instead' also shows the Type instead button", () => {
  const onend = between("rec.onend = function", "\n    };");
  assert.match(onend, /type instead\."[\s\S]{0,80}offerTyping\(\)/);
});

test("a stuck phone code gives the button back after 10 seconds: Cancel, or try again", () => {
  const start = between("function start() {", "function stop(keepStatus, action)");
  assert.match(start, /Still getting a code ready[\s\S]{0,200}btn\.disabled = false;[\s\S]{0,120}peer \? "Cancel" : "Connect a phone"/);
});

test("a browser that refuses to change the address does not break the layout button", () => {
  assert.match(page, /try \{[^}]*history\.replaceState\(/);
});

test("a second tap after a stuck load never makes two phone links: an old load that finishes late is ignored", () => {
  const start = between("function start() {", "function stop(keepStatus, action)");
  assert.match(start, /var gen = \+\+tries;/);
  assert.match(start, /\.then\(function \(\) \{\s*if \(gen !== tries\) return;/);
  assert.match(between("function stop(keepStatus, action) {", "\n    }"), /tries\+\+/);
});

test("a phone code that arrives after the button came back relabels it Cancel, so a tap does not cancel by surprise", () => {
  const start = between("function start() {", "function stop(keepStatus, action)");
  assert.match(start, /peer = new window\.Peer\(id\);\s*if \(!btn\.disabled\) btn\.lastChild\.textContent = "Cancel";/);
});

test("events from an old, stopped phone link are ignored", () => {
  const start = between("function start() {", "function stop(keepStatus, action)");
  assert.match(start, /var mine = peer;/);
  assert.match(start, /peer\.on\("error", function \(e\) \{\s*if \(peer !== mine\) return;/);
});
