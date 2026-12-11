// The framing hint: "Keep your hands in the picture" under the camera view.
// Why it exists: the robustness study (eval/robustness/RESULTS.md on branch ultra-l12-build, EXPLORATORY)
// found that a signer partly out of the picture is the one camera problem that hurts the reader.
// Hand positions here are MADE UP: 21 points, like MediaPipe's hand landmarks (x and y from 0 to 1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createFramingHint, handInPicture, FRAMING_HINT_DELAY_MS, FRAMING_HINT_TEXT
} from "../src/camera/framing-hint.js";

// A made-up hand: 21 points in a small box centred on (cx, cy).
function hand(cx = 0.5, cy = 0.5, size = 0.1) {
  return Array.from({ length: 21 }, (_, i) => ({
    x: cx + ((i % 5) / 4 - 0.5) * size,
    y: cy + (Math.floor(i / 5) / 4 - 0.5) * size,
    z: 0
  }));
}

// Feeds frames 33 ms apart (about 30 frames a second) and returns what the hint said after each.
function run(hint, framesOfHands, start = 1000, stepMs = 33) {
  return framesOfHands.map((hands, i) => hint.update(hands, start + i * stepMs));
}
const noHands = (n) => Array.from({ length: n }, () => []);
const withHand = (n, h = hand()) => Array.from({ length: n }, () => [h]);

// ---------- which hands count as "in the picture" ----------
test("a hand well inside the picture counts as in the picture", () => {
  assert.equal(handInPicture(hand(0.5, 0.5)), true);
});

test("a hand with points past the left edge is cut off", () => {
  assert.equal(handInPicture(hand(0.02, 0.5)), false);
});

test("a hand with points past the right, top or bottom edge is cut off", () => {
  assert.equal(handInPicture(hand(0.98, 0.5)), false);
  assert.equal(handInPicture(hand(0.5, 0.02)), false);
  assert.equal(handInPicture(hand(0.5, 0.98)), false);
});

test("missing or empty landmarks never count as a hand", () => {
  assert.equal(handInPicture(undefined), false);
  assert.equal(handInPicture(null), false);
  assert.equal(handInPicture([]), false);
});

// ---------- when the hint shows ----------
test("the wait is about 1.5 seconds", () => {
  assert.equal(FRAMING_HINT_DELAY_MS, 1500);
});

test("no hint while a hand is in the picture", () => {
  const shown = run(createFramingHint(), withHand(120));
  assert.ok(shown.every((s) => s === false));
});

test("no hint for a short gap with no hands (under 1.5 seconds)", () => {
  // 30 frames at 33 ms = about 1 second: a normal pause between signs.
  const shown = run(createFramingHint(), [...withHand(10), ...noHands(30), ...withHand(10)]);
  assert.ok(shown.every((s) => s === false));
});

test("the hint shows once no hand has been found for 1.5 seconds", () => {
  const hint = createFramingHint();
  assert.equal(hint.update([], 0), false);
  assert.equal(hint.update([], 1499), false);
  assert.equal(hint.update([], 1500), true);
  assert.equal(hint.update([], 4000), true);
});

test("the hint hides on the first frame a hand is back in the picture", () => {
  const hint = createFramingHint();
  hint.update([], 0);
  assert.equal(hint.update([], 2000), true);
  assert.equal(hint.update([hand()], 2033), false);
});

test("after a hand comes back, the 1.5 second wait starts over", () => {
  const hint = createFramingHint();
  hint.update([], 0);
  hint.update([], 2000);              // showing
  hint.update([hand()], 2033);        // hidden
  assert.equal(hint.update([], 2066), false);
  assert.equal(hint.update([], 3500), false);
  assert.equal(hint.update([], 3566), true);
});

test("a hand cut off by the picture's edge for 1.5 seconds also shows the hint", () => {
  const shown = run(createFramingHint(), withHand(60, hand(0.02, 0.5)));
  assert.equal(shown.at(-1), true);
});

test("one hand in the picture is enough, even if the other is cut off", () => {
  const shown = run(createFramingHint(), Array.from({ length: 60 }, () => [hand(0.02, 0.5), hand(0.6, 0.5)]));
  assert.ok(shown.every((s) => s === false));
});

test("reset forgets the wait, so a restarted camera waits the full 1.5 seconds again", () => {
  const hint = createFramingHint();
  hint.update([], 0);
  assert.equal(hint.update([], 1600), true);
  hint.reset();
  assert.equal(hint.update([], 1700), false);
  assert.equal(hint.update([], 3100), false);
  assert.equal(hint.update([], 3200), true);
});

test("a missing hands list (tracker returned nothing) counts as no hands", () => {
  const hint = createFramingHint();
  hint.update(undefined, 0);
  assert.equal(hint.update(null, 1500), true);
});

test("the wait can be set, for tests or a later tuning", () => {
  const hint = createFramingHint({ delayMs: 500 });
  hint.update([], 0);
  assert.equal(hint.update([], 499), false);
  assert.equal(hint.update([], 500), true);
});

// ---------- the words ----------
test("the hint has plain words in English, Spanish and Chinese", () => {
  for (const lang of ["en", "es", "zh"]) {
    assert.equal(typeof FRAMING_HINT_TEXT[lang], "string", "missing: " + lang);
    assert.ok(FRAMING_HINT_TEXT[lang].trim().length > 0, "empty: " + lang);
  }
  assert.equal(FRAMING_HINT_TEXT.en, "Keep your hands in the picture");
  assert.match(FRAMING_HINT_TEXT.zh, /[一-鿿]/);
});

// ---------- the page (static check of index.html; the camera itself runs only in a browser) ----------
const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = (sel) => {
  const m = page.match(new RegExp(sel.replace(/[#.]/g, "\\$&") + "\\s*\\{([^}]*)\\}"));
  return m ? m[1] : "";
};

test("the page has one hint line inside the camera view, read out politely", () => {
  const m = page.match(/<div id="framingHint"[^>]*>/);
  assert.ok(m, "no #framingHint element");
  assert.match(m[0], /aria-live="polite"/);
  const box = page.slice(page.indexOf('<div id="camBox">'), page.indexOf('<div class="cam-under">'));
  assert.ok(box.includes('id="framingHint"'), "the hint is not inside the camera view");
});

test("the hint floats over the camera view, so nothing below it jumps", () => {
  assert.match(css("#framingHint"), /position:\s*absolute/);
  assert.match(page, /#framingHint:empty\s*\{\s*display:\s*none;?\s*\}/);
});

test("the hint never flashes, blinks or moves", () => {
  const rule = css("#framingHint");
  assert.doesNotMatch(rule, /animation|transition/);
});

test("the page uses the tested hint logic and its words", () => {
  assert.match(page, /import \{[^}]*createFramingHint[^}]*\} from "\.\/src\/camera\/framing-hint\.js"/);
  assert.match(page, /FRAMING_HINT_TEXT\[/);
});
