// Caption size and where things sit. Rewritten Dec 24, when every page got the one layout: the phone
// card no longer moves in and out of "More", so the tests of that move went with the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { bigCaptionRem, bigCaptions, refitCaption } from "../src/ui/captions-first.js";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const fakeTalk = (size) => ({ size, getSize() { return this.size; }, setSize(s) { this.size = s; } });

test("captions start big, once, and follow the screen until staff pick a size", () => {
  const state = {}, talk = fakeTalk(2.25);
  bigCaptions(state, { talk, captionWidth: 375 });
  assert.equal(talk.size, bigCaptionRem(375));
  refitCaption(talk, state, 700);
  assert.equal(talk.size, 5);
  talk.setSize(3);                       // staff tapped Smaller text
  refitCaption(talk, state, 375);
  assert.equal(talk.size, 3);
  bigCaptions(state, { talk, captionWidth: 900 });
  assert.equal(talk.size, 3, "a second call changes nothing");
});

test("a caption that is already bigger stays", () => {
  const state = {}, talk = fakeTalk(6);
  bigCaptions(state, { talk, captionWidth: 375 });
  assert.equal(talk.size, 6);
  assert.equal(state.bigSet, null);
});

test("a computer reads the page in the order people see it: staff, customer, signs, pick, phone, more", () => {
  const order = ['class="staff"', 'class="customer"', 'id="signs"', 'id="prefCard"', 'id="phoneCard"', 'id="more"'].map((s) => page.indexOf(s));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(order.every((at) => at > 0));
});

test("the Sign reader, Tracking and Teach cards in More hide with sign reading", () => {
  for (const title of ["readerTitle", "trackTitle", "teachTitle"]) {
    assert.match(page, new RegExp(`<section class="card sign-extra" aria-labelledby="${title}">`));
  }
  assert.match(page, /body\.signing-hidden \.sign-extra \{ display: none; \}/);
});

test("a ?layout= link is saved once, then taken out of the address", () => {
  assert.match(page, /history\.replaceState\(/);
});
