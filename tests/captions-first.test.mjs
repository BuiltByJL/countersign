// "Captions first": a layout where the hearing person does the work. Staff captions, staff typing and
// the phone link come first; the customer picks how they want to talk; sign reading is a labeled
// experiment behind a button. An addition: the old layout stays the default and one tap switches back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../index.html", import.meta.url), "utf8");   // static checks below
import { LAYOUT_KEY, readLayout, nextLayout, PREFERENCES, preferenceMessage, BIG_CAPTION_REM, bigCaptionRem, refitCaption, showSigning } from "../src/ui/captions-first.js";

test("the old layout stays the default for a first-time visitor", () => {
  assert.equal(readLayout({}), "classic");
  assert.equal(readLayout({ search: "", stored: null }), "classic");
});

test("a saved choice is kept between visits", () => {
  assert.equal(readLayout({ stored: "captions" }), "captions");
  assert.equal(readLayout({ stored: "classic" }), "classic");
});

test("a link can open either layout, and wins over the saved choice", () => {
  assert.equal(readLayout({ search: "?layout=captions", stored: "classic" }), "captions");
  assert.equal(readLayout({ search: "?x=1&layout=classic", stored: "captions" }), "classic");
});

test("unknown or broken values fall back to the old layout", () => {
  assert.equal(readLayout({ search: "?layout=../../etc", stored: "<script>" }), "classic");
  assert.equal(readLayout({ search: "?layout=", stored: 42 }), "classic");
});

test("one tap switches back and forth", () => {
  assert.equal(nextLayout("classic"), "captions");
  assert.equal(nextLayout("captions"), "classic");
  assert.equal(nextLayout("anything else"), "captions");
  assert.equal(typeof LAYOUT_KEY, "string");
});

test("the customer picks how to talk; nothing assumes they lip-read or want to sign", () => {
  const keys = PREFERENCES.map((p) => p.key);
  assert.deepEqual(keys, ["phone", "type", "write", "captions"]);
  for (const p of PREFERENCES) {
    assert.ok(p.label.length > 0 && p.label.length <= 28, p.key + " label fits a button");
    assert.doesNotMatch(p.label, /lip|face me/i);
  }
});

test("a pick becomes a plain message the staff can read and act on", () => {
  assert.equal(preferenceMessage("phone"), "I'd like to type on my phone.");
  assert.equal(preferenceMessage("type"), "I'd like to type here.");
  assert.equal(preferenceMessage("write"), "Can we write on paper, please?");
  assert.equal(preferenceMessage("captions"), "Please talk. I'll read the captions.");
  assert.equal(preferenceMessage("nope"), null);
});

test("captions are bigger in this layout, but still fit a phone", () => {
  assert.ok(BIG_CAPTION_REM >= 5 && BIG_CAPTION_REM <= 7);
  assert.equal(bigCaptionRem(900), BIG_CAPTION_REM);    // tablet or laptop caption box
  // A 375-pixel phone: about 7 big letters a line, not 4 (found in the browser check, Dec 11).
  // Measured Dec 11 in Chrome: "Unfortunately" (13 letters) is 6.2 times the font size wide. At the
  // old 60px it needed 372px in a 238px box and broke mid-word. It must fit on one line now.
  for (const box of [238, 293, 400, 600]) assert.ok(bigCaptionRem(box) * 16 * 6.2 <= box, `box ${box}`);
  assert.equal(bigCaptionRem(NaN), BIG_CAPTION_REM);
  assert.equal(bigCaptionRem(100), 2);                    // never tinier than 2rem (32px)
});

test("while nothing has been said yet, the empty hint stays small so the pick card shows on a phone", () => {
  assert.match(page, /body\.captions-first #message:empty::before\s*\{[^}]*font-size:\s*2\dpx/);
});


test("the page has the switch, the pick card and the experimental label", () => {
  assert.match(page, /id="layoutBtn"/);
  assert.match(page, /id="prefCard"/);
  assert.match(page, /id="signToggle"[^>]*>[^<]*Sign reading \(experimental\)/);
  assert.match(page, /src\/ui\/captions-first\.js/);
});

test("hiding sign reading also stops the camera, so it never runs out of sight", () => {
  assert.match(page, /window\.CounterSignCamera\s*=/);
});

test("hiding sign reading stops a running camera, and showing it never starts one", () => {
  const classes = new Set(), attrs = {};
  const card = { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
  const toggle = { setAttribute: (k, v) => { attrs[k] = v; } };
  const doc = { querySelector: () => card, getElementById: () => toggle };
  let stops = 0;
  const running = { on: true, stop: () => { stops++; } }, idle = { on: false, stop: () => { stops++; } };
  showSigning(doc, false, { camera: running });
  assert.equal(stops, 1);
  assert.ok(classes.has("signing-hidden"));
  assert.equal(attrs["aria-expanded"], "false");
  showSigning(doc, false, { camera: idle });
  assert.equal(stops, 1);                        // nothing running: nothing to stop
  showSigning(doc, true, { camera: running });
  assert.equal(stops, 1);
  assert.ok(!classes.has("signing-hidden"));
  assert.equal(attrs["aria-expanded"], "true");
  showSigning(doc, false);                       // no camera hook: no crash
});

test("turning the tablet or resizing refits the big caption, unless staff chose a size", () => {
  const talk = { size: 2.25, getSize() { return this.size; }, setSize(v) { this.size = v; } };
  const state = { oldSize: 2.25, bigSet: 5 };
  talk.size = 5;
  refitCaption(talk, state, 300);                       // portrait phone: smaller, so words fit
  assert.equal(talk.size, bigCaptionRem(300));
  assert.equal(state.bigSet, talk.size);
  refitCaption(talk, state, 900);                       // back to wide
  assert.equal(talk.size, 5);
  talk.size = 6;                                        // staff tapped + : leave it alone
  refitCaption(talk, state, 300);
  assert.equal(talk.size, 6);
  const classic = { oldSize: null, bigSet: null }, t2 = { ...talk, size: 2.25 };
  refitCaption(t2, classic, 300);                       // classic layout: nothing to do
  assert.equal(t2.size, 2.25);
});
