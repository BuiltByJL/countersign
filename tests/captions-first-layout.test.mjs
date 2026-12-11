// applyLayout on a small fake page: switching to "Captions first" and back must put everything back.
// Written after the Dec 11 code review found the phone card drawn at the bottom and a caption size
// that no longer followed the screen width after switching back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { bigCaptionRem, applyLayout } from "../src/ui/captions-first.js";

class FakeNode {
  constructor(id = null, classes = [], comment = false) {
    this.id = id; this.classes = new Set(classes); this.comment = comment;
    this.children = []; this.parentNode = null; this.hidden = false; this.attrs = {};
    const self = this;
    this.classList = { toggle(c, on) { if (on) self.classes.add(c); else self.classes.delete(c); }, contains: (c) => self.classes.has(c) };
  }
  insertBefore(node, ref) {
    if (node.parentNode) node.remove();
    const i = ref ? this.children.indexOf(ref) : this.children.length;
    assert.ok(i >= 0, "reference node is a child");
    this.children.splice(i, 0, node); node.parentNode = this; return node;
  }
  append(...nodes) { for (const n of nodes) this.insertBefore(n, null); return this; }
  remove() { const p = this.parentNode; p.children.splice(p.children.indexOf(this), 1); this.parentNode = null; }
  setAttribute(k, v) { this.attrs[k] = v; }
  *all() { yield this; for (const c of this.children) yield* c.all(); }
}

function fakePage() {
  const n = (id, ...cls) => new FakeNode(id, cls);
  const body = n("body");
  const main = n("main", "app"), stage = n("stage", "stage"), staff = n(null, "card", "staff"), customer = n(null, "card", "customer");
  const more = n("more", "more"), col = n(null, "more-col"), phoneCard = n("phoneCard", "card"), conv = n(null, "card");
  stage.append(n("layoutBtn"), n("prefCard"));
  customer.append(n("signToggle"));
  col.append(phoneCard, conv); more.append(col);
  main.append(stage, staff, customer, more); body.append(main);
  const find = (pred) => { for (const x of body.all()) if (pred(x)) return x; return null; };
  const doc = {
    body,
    getElementById: (id) => find((x) => x.id === id),
    querySelector: (sel) => { const cls = sel.split(".").filter(Boolean); return find((x) => cls.every((c) => x.classes.has(c))); },
    createComment: (text) => new FakeNode(null, [], true)
  };
  return { doc, main, stage, staff, customer, more, col, phoneCard, conv };
}

function fakeTalk(size, fixed) {
  const talk = { size, fixed, resets: 0,
    getSize: () => talk.size, setSize: (s) => { talk.size = s; talk.fixed = true; },
    hasFixedSize: () => talk.fixed, resetSize: () => { talk.fixed = false; talk.size = size; talk.resets++; } };
  return talk;
}

test("the phone card moves after the staff card, and back into More in its old place", () => {
  const p = fakePage(), state = {};
  applyLayout(p.doc, "captions", { state });
  assert.deepEqual(p.main.children, [p.stage, p.staff, p.phoneCard, p.customer, p.more]);
  assert.ok(p.col.children[0].comment, "a placeholder marks its old place");
  applyLayout(p.doc, "captions", { state });          // twice in a row: no second move or placeholder
  assert.equal(p.col.children.filter((c) => c.comment).length, 1);
  applyLayout(p.doc, "classic", { state });
  assert.deepEqual(p.col.children, [p.phoneCard, p.conv]);
  assert.deepEqual(p.main.children, [p.stage, p.staff, p.customer, p.more]);
  assert.ok(!p.doc.body.classes.has("captions-first"));
  assert.equal(p.doc.getElementById("prefCard").hidden, true);
});

test("switching back hands the caption size back to the screen-width rules", () => {
  const p = fakePage(), state = {}, talk = fakeTalk(2.25, false);
  applyLayout(p.doc, "captions", { state, talk, captionWidth: 375 });
  assert.equal(talk.size, bigCaptionRem(375));
  assert.equal(state.bigSet, talk.size);
  applyLayout(p.doc, "classic", { state, talk, captionWidth: 375 });
  assert.equal(talk.fixed, false);                    // not pinned at a fixed size any more
  assert.equal(talk.resets, 1);
  assert.equal(talk.size, 2.25);
});

test("a size staff chose with + before switching comes back exactly", () => {
  const p = fakePage(), state = {}, talk = fakeTalk(4, true);
  applyLayout(p.doc, "captions", { state, talk, captionWidth: 1024 });
  assert.equal(talk.size, 5);
  applyLayout(p.doc, "classic", { state, talk, captionWidth: 1024 });
  assert.equal(talk.size, 4);
  assert.equal(talk.resets, 0);
});

test("hiding sign reading also marks the page, so sign cards in More can hide too", () => {
  const p = fakePage(), state = {};
  applyLayout(p.doc, "captions", { state });
  assert.ok(p.doc.body.classes.has("signing-hidden"));
  applyLayout(p.doc, "classic", { state });
  assert.ok(!p.doc.body.classes.has("signing-hidden"));
});

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("the page grid has a place for the phone card in this layout, wide and narrow", () => {
  assert.match(page, /body\.captions-first \.app \{[^}]*grid-template-areas: "stage stage" "staff customer" "phone customer" "more customer"/);
  assert.match(page, /body\.captions-first #phoneCard \{ grid-area: phone; \}/);
  const narrow = page.slice(page.indexOf("@media (max-width: 720px)"));
  assert.match(narrow, /body\.captions-first \.app \{[^}]*grid-template-areas: "stage" "staff" "phone" "customer" "more"/);
});

test("the Sign reader, Tracking and Teach cards in More hide with sign reading", () => {
  for (const title of ["readerTitle", "trackTitle", "teachTitle"]) {
    assert.match(page, new RegExp(`<section class="card sign-extra" aria-labelledby="${title}">`));
  }
  assert.match(page, /body\.signing-hidden \.sign-extra \{ display: none; \}/);
});

test("the page gives the size hooks, and a ?layout= link is saved once, then taken out of the address", () => {
  assert.match(page, /window\.CounterTalk\.hasFixedSize = /);
  assert.match(page, /window\.CounterTalk\.resetSize = /);
  assert.match(page, /history\.replaceState\(/);
});
