import { test } from "node:test";
import assert from "node:assert/strict";
import { tally, knnHeldOut } from "../eval/score.mjs";
import { SHAPES, rotate, mirror } from "./helpers/fake-hand.mjs";

const pack = (hand) => hand.map((p) => [p.x, p.y, p.z]);
const row = (label, hand, i, extra = {}) => ({ file: label + i + ".jpg", label, signer: null, hand: hand && pack(hand), world: hand && pack(hand), side: "Right", ...extra });

test("tally counts right, wrong and no answer, and a photo with no hand is no answer", () => {
  const rows = [row("A", SHAPES.A(), 1), row("A", SHAPES.A(), 2), row("A", null, 3), row("B", SHAPES.B(), 1), row("Q", SHAPES.B(), 1)];
  const guesses = { "A1.jpg": "A", "A2.jpg": "S", "A3.jpg": "A", "B1.jpg": null };
  const r = tally(rows, (x) => guesses[x.file], ["A", "B"]);
  assert.equal(r.photos, 4);                      // Q is not in the label list
  assert.deepEqual([r.right, r.wrong, r.none], [1, 1, 2]);
  assert.equal(r.accuracy, 25);
  assert.equal(r.rightWhenAnswered, 50);
  assert.equal(r.answered, 50);
  assert.deepEqual(r.perLabel.A.confusions, { S: 1 });
});

test("held-out scoring never lets a photo vote for itself", () => {
  // One photo per letter: with itself held out, there is nothing left to match, so no answers.
  const lonely = ["L", "V", "Y"].map((l) => row(l, SHAPES[l](), 0));
  assert.equal(knnHeldOut(lonely, ["L", "V", "Y"]).result.right, 0);
  // Ten varied photos per letter: now the others can vote.
  const rows = [];
  for (const l of ["L", "V", "Y"]) for (let i = 0; i < 10; i++) rows.push(row(l, rotate(SHAPES[l](), i - 5), i));
  const out = knnHeldOut(rows, ["L", "V", "Y"]);
  assert.equal(out.result.right, 30);
  assert.match(out.split, /5 groups per letter/);
});

test("with signer ids, whole signers are held out together", () => {
  const rows = [];
  for (const signer of ["s1", "s2", "s3"]) {
    for (const l of ["L", "Y"]) for (let i = 0; i < 4; i++) rows.push(row(l, rotate(SHAPES[l](), i), signer + i, { signer }));
  }
  const out = knnHeldOut(rows, ["L", "Y"]);
  assert.match(out.split, /whole signers held out \(3 signers/);
  assert.equal(out.result.right, 24);
  // A left hand is mirrored before matching.
  rows.push(row("L", mirror(SHAPES.L()), "left", { signer: "s1", side: "Left" }));
  assert.equal(knnHeldOut(rows, ["L", "Y"]).result.right, 25);
});

import { splitDevTest, groupOf, GRID, pickBest, crossValidate } from "../eval/score.mjs";

test("edited copies of one source photo share a group and never straddle the split", () => {
  assert.equal(groupOf("letters/A/A12_jpg.rf.abc123.jpg"), "A12");
  assert.equal(groupOf("letters/A/A12_jpg.rf.zzz999.jpg"), "A12");
  const rows = [];
  for (const label of ["A", "B"]) for (let i = 0; i < 10; i++) for (const copy of ["x", "y"])
    rows.push({ file: "letters/" + label + "/" + label + i + "_jpg.rf." + copy + ".jpg", label });
  const { dev, test: held } = splitDevTest(rows);
  assert.equal(dev.length, 24);
  assert.equal(held.length, 16);
  const devGroups = new Set(dev.map((r) => r.label + groupOf(r.file)));
  assert.ok(held.every((r) => !devGroups.has(r.label + groupOf(r.file))));
  assert.deepEqual(splitDevTest(rows).dev.map((r) => r.file), dev.map((r) => r.file));
});

test("the selection rule is right minus wrong, ties to more right, then the earlier row", () => {
  assert.equal(GRID.length, 60);
  assert.equal(pickBest([{ right: 5, wrong: 1 }, { right: 6, wrong: 1 }, { right: 9, wrong: 5 }]), 1);
  assert.equal(pickBest([{ right: 5, wrong: 1 }, { right: 6, wrong: 2 }]), 1);
  assert.equal(pickBest([{ right: 5, wrong: 1 }, { right: 5, wrong: 1 }]), 0);
});

test("cross-validation on development photos scores clean fake hands right", () => {
  const rows = [];
  for (const label of ["A", "V", "Y"]) for (let i = 0; i < 10; i++) {
    const pts = rotate(SHAPES[label](), i * 3).map((p) => [p.x, p.y, p.z]);
    rows.push({ file: label + i + ".jpg", label, hand: pts, world: pts, side: "Right" });
  }
  const r = crossValidate(rows, ["A", "V", "Y"], GRID.find((g) => g.recipe.kind === "canonical" && g.k === 1));
  assert.equal(r.right, 30);
});
