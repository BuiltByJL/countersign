// Plain words on the page: messages a person sees when live captions fail.
// A static check of index.html (the caption code runs only in a browser with a microphone).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("live caption errors never show the browser's raw error code", () => {
  // e.g. "Captions stopped (audio-capture)" means nothing to a clerk.
  assert.doesNotMatch(page, /status\.textContent\s*=\s*[^;\n]*\+\s*e\.error/);
});

test("each caption failure the browser can report has a plain message that says what to do", () => {
  for (const code of ["not-allowed", "no-speech", "network", "audio-capture", "language-not-supported"]) {
    assert.match(page, new RegExp(`e\\.error === "${code}"`), `no plain message for ${code}`);
  }
  assert.match(page, /No microphone was found/);
  assert.match(page, /can't make captions in this language/);
});
