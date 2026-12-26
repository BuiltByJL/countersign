// Close call (Dec 11): the page tells the clerk when the two suggestions are a toss-up,
// and goes back to the plain heading for a sure guess. Rule: src/signs/whole-signs.js pickSuggestions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the suggestion heading says 'Close call' for a toss-up and resets for a sure guess", () => {
  const fn = html.slice(html.indexOf("function showWholeSignChoices"), html.indexOf("function clearWholeSignChoices"));
  assert.match(fn, /picks\.closeCall \? WHOLE_ASK_CLOSE : WHOLE_ASK_SURE/);
  assert.match(html, /const WHOLE_ASK_CLOSE = "Close call\./);
  assert.match(html, /const WHOLE_ASK_SURE = "Did they sign:";/);
  assert.match(html, /id="wholeSignAskTitle" aria-live="polite">Did they sign:</);   // a screen reader hears the change
});

test("public help describes uncertainty without promising two options or automatic speech", () => {
  assert.doesNotMatch(html, /both are shown and marked "Close call"|read aloud and saved once|% sure/);
  assert.match(html, /39 isolated words[\s\S]*suggest a word or show nothing/);
  assert.match(html, /spoken only if reading aloud is on/);
});
