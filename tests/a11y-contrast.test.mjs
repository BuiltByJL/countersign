// Colour contrast against WCAG 2.2 AA, read straight from index.html's colour variables (light and
// dark). Text needs 4.5:1 (1.4.3); the edge of a control, or what shows its state, needs 3:1 (1.4.11).
// Added Dec 11 after an accessibility pass found dark-mode Stop text, typing-box edges and the
// pressed language button under these lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");

function vars(block) {
  const out = {};
  for (const m of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const light = vars(page.slice(page.indexOf(":root {"), page.indexOf("@media (prefers-color-scheme: dark)")));
const darkBlock = page.slice(page.indexOf("@media (prefers-color-scheme: dark)"));
const dark = { ...light, ...vars(darkBlock.slice(0, darkBlock.indexOf("}\n  }"))) };

function rgba(v) {
  if (v.startsWith("#")) {
    let h = v.slice(1);
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const n = v.match(/[\d.]+/g).map(Number);
  return [n[0], n[1], n[2], n[3] ?? 1];
}
// A see-through colour is drawn over what is behind it.
const over = (top, under) => { const [r, g, b, a] = top; return [0, 1, 2].map((i) => [r, g, b][i] * a + under[i] * (1 - a)); };
const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
export function ratio(fg, bg, theme) {
  const col = (v) => rgba(v.startsWith("var(") ? theme[v.slice(6, -1)] : v);
  const b = over(col(bg), [255, 255, 255]);
  const f = over(col(fg), b);
  const [L1, L2] = [lum(f), lum(b)].sort((x, y) => y - x);
  return (L1 + 0.05) / (L2 + 0.05);
}

const cssRule = (sel) => { const i = page.indexOf(sel + " {"); assert.ok(i >= 0, sel); return page.slice(i, page.indexOf("}", i)); };
const prop = (rule, name) => rule.match(new RegExp(`(?:^|[;{\\s])${name}:\\s*([^;]+);`))?.[1].trim();

// The big panel keeps its own colors by day and by night.
test("the panel, the phone's bubbles and Your turn are readable (4.5:1) on green, yellow and black", () => {
  const start = vars(cssRule("#display")), staff = { ...start, ...vars(cssRule("#display:has(#who.owner)")) };
  const customer = { ...start, ...vars(cssRule("#display:has(#who.customer)")) };
  for (const [colors, bg] of [[start, light.board], [staff, light.green], [customer, light.yellow]]) {
    for (const name of ["ink", "ink-2", "ink-3", "danger"]) assert.ok(ratio(colors[name], bg, light) >= 4.5, `${name} ${colors[name]} on ${bg}`);
  }
  assert.ok(ratio(staff.owner, light.green, light) >= 4.5);
  assert.ok(ratio(customer.customer, light.yellow, light) >= 4.5);
  for (const sel of ["#pMsgs li.them, .try-msgs li.them", "#pMsgs li.me, .try-msgs li.me", ".your-turn, .try-turn", '.your-turn[data-turn="customer"], .try-phone .try-turn']) {
    const r = cssRule(sel);
    assert.ok(ratio(prop(r, "color"), prop(r, "background"), light) >= 4.5, sel);
  }
});

for (const [name, theme] of [["light", light], ["dark", dark]]) {
  test(`${name}: words and buttons on both sides' backgrounds are readable (4.5:1)`, () => {
    for (const bg of ["staff-wash", "cust-wash", "card", "bg", "raised"]) {
      for (const fg of ["ink", "ink-2", "danger"]) assert.ok(ratio(theme[fg], theme[bg], theme) >= 4.5, `${fg} on ${bg}`);
    }
    for (const [fg, bg] of [["owner", "staff-wash"], ["customer", "cust-wash"], ["ink", "staff-hover"], ["ink", "cust-hover"], ["go-ink", "go"]]) {
      assert.ok(ratio(theme[fg], theme[bg], theme) >= 4.5, `${fg} on ${bg}`);
    }
    for (const bg of ["card", "bg", "staff-wash", "cust-wash"]) {
      assert.ok(ratio(theme["field-line"], theme[bg], theme) >= 3, `box edge on ${bg}`);
      assert.ok(ratio(theme.focus, theme[bg], theme) >= 3, `focus ring on ${bg}`);
    }
  });

  test(`${name}: the red Stop button's text is readable (4.5:1)`, () => {
    const r = cssRule("#listenBtn.on, #camBtn.on");
    const r1 = ratio(prop(r, "color"), prop(r, "background"), theme);
    assert.ok(r1 >= 4.5, r1.toFixed(2));
  });

  test(`${name}: typing boxes have a visible edge (3:1 against the card)`, () => {
    for (const sel of [".row input", "textarea#notes"]) {
      const edge = prop(cssRule(sel), "border").split(" ").slice(2).join(" ");
      const r1 = ratio(edge, "var(--card)", theme);
      assert.ok(r1 >= 3, `${sel} ${r1.toFixed(2)}`);
    }
  });

  test(`${name}: a pressed switch (EN, ES, 中文 and the others) stands out from the unpressed ones (3:1)`, () => {
    const pressed = cssRule('.seg button[aria-pressed="true"]');
    const bar = prop(pressed, "box-shadow").match(/inset 0 -\d+px 0 (var\(--[\w-]+\)|#\w+)/)?.[1];
    assert.ok(bar, "a bar under it");
    for (const bg of ["var(--card)", "var(--staff-wash)"]) assert.ok(ratio(bar, bg, theme) >= 3, bg);
    assert.match(pressed, /font-weight: 600/, "and bolder, so color is not the only sign");
  });

  test(`${name}: plain and quiet text stays readable (4.5:1)`, () => {
    for (const [fg, bg] of [["var(--ink)", "var(--card)"], ["var(--ink-2)", "var(--card)"], ["var(--ink-3)", "var(--card)"],
      ["var(--ink-3)", "var(--raised)"], ["var(--accent-ink)", "var(--accent)"], ["var(--owner)", "var(--card)"]]) {
      const r1 = ratio(fg, bg, theme);
      assert.ok(r1 >= 4.5, `${fg} on ${bg}: ${r1.toFixed(2)}`);
    }
  });
}
