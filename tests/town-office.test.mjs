// Town office mode (Dec 22): "?place=office" is a clerk's window or a school front office.
// The shop stays the default. These cover the office wording and translations, the "Try it"
// walkthrough, and the big caption coming back into view after someone taps Show.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import "../src/ui/places.js";
import { STEPS, DONE_LINE, DEMO_LABEL, LIMITS, stateAfter, mountTryIt } from "../src/ui/try-it.js";
import { PREFERENCES, preferenceMessage } from "../src/ui/captions-first.js";

const { readPlace, OFFICE, officeWords, applyOfficePage } = globalThis.CounterPlaces;
const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const between = (from, to) => {
  const a = page.indexOf(from), b = page.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `page block not found: ${from}`);
  return page.slice(a, b);
};
const shopDict = vm.runInNewContext(`${between("var DICT = {", "var NONE =").replace(/if \(OFFICE\)[^\n]*/, "")}; DICT`);
const key = (text) => text.toLowerCase().trim().replace(/[!.]+$/, "");
const translated = (text, lang) => OFFICE.dict[lang][key(text)] || shopDict[lang][key(text)];

test("only ?place=office turns the office on; everything else is the shop", () => {
  assert.equal(readPlace("?place=office"), "office");
  assert.equal(readPlace("?layout=classic&place=office"), "office");
  for (const other of ["", "?place=shop", "?place=OFFICE", "?place=office2", "?office", undefined, null]) {
    assert.equal(readPlace(other), "shop", String(other));
  }
});

test("the shop's own phrases are unchanged", () => {
  const list = (name) => vm.runInNewContext(between(`var ${name} = [`, "];") + `]; ${name}`);
  assert.deepEqual([...list("CUSTOMER_PHRASES")], ["Hello", "Where is…", "How much is this?", "Do you have…",
    "I'm looking for…", "Can you write it down?", "Please face me so I can read", "Cash", "Card", "Thank you"]);
  assert.deepEqual([...list("OWNER_PHRASES")], ["Yes", "No", "One moment, please", "Over there", "Sold out, sorry",
    "Coming in next week", "Total is $", "Cash or card?", "Thank you"]);
});

test("office phrases are office phrases, on both sides", () => {
  for (const wanted of ["Please fill out this form", "Do you have photo ID?", "Please go to Window 2"]) {
    assert.ok(OFFICE.ownerPhrases.includes(wanted), wanted);
  }
  const all = [...OFFICE.ownerPhrases, ...OFFICE.customerPhrases].join(" | ");
  assert.doesNotMatch(all, /sold out|cash|card|how much is this|looking for|next week/i);
  assert.ok(OFFICE.customerPhrases.includes("I need a sign language interpreter"));
  assert.ok(OFFICE.customerPhrases.includes("Yes") && OFFICE.customerPhrases.includes("No"), "a resident can answer a yes or no question");
});

test("every office phrase that shows right away has Spanish and Chinese", () => {
  const shown = [...OFFICE.ownerPhrases, ...OFFICE.customerPhrases].filter((p) => !/[…$]$/.test(p));
  const prefs = PREFERENCES.map((p) => preferenceMessage(p.key));
  const demo = STEPS.map((s) => s.text);
  for (const lang of ["es", "zh"]) {
    for (const text of [...shown, ...prefs, ...demo]) assert.ok(translated(text, lang), `${lang}: ${text}`);
  }
});

test("office wording swaps customer and counter, and leaves the sign reader's counter words alone", () => {
  assert.equal(officeWords("Customer: tap one. Staff will follow."), "Resident: tap one. Staff will follow.");
  assert.equal(officeWords("the next customer's privacy"), "the next resident's privacy");
  assert.equal(officeWords("Type to the counter"), "Type to the window");
  assert.equal(officeWords("shows on the counter screen."), "shows on the office screen.");
  assert.equal(officeWords("The counter ended the chat."), "The office ended the chat.");
  assert.equal(officeWords("It knows 39 counter words."), "It knows 39 counter words.");
  assert.equal(officeWords("Countersign"), "Countersign");
});

test("no page text says customer once the office wording is applied", () => {
  const body = page.slice(page.indexOf("<body>"))
    .replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<p class="tagline">[^<]*<\/p>/, " ");   // the office writes its own tagline
  const shown = [...body.matchAll(/>([^<]+)</g)].map((m) => m[1]);
  const labels = [...body.matchAll(/(?:aria-label|placeholder|title|alt)="([^"]*)"/g)].map((m) => m[1]);
  const left = [...shown, ...labels].map(officeWords).filter((t) => /customer/i.test(t));
  assert.deepEqual(left, []);
});

test("every status line about a customer or the counter goes through the office wording", () => {
  const script = between("// ---------- Text from a phone ----------", "</script>");
  const lines = [...script.matchAll(/(say\()?"([^"\n]*(?:the next customer|the customer to scan|the counter)[^"\n]*)"/g)];
  assert.ok(lines.length >= 6, "expected the phone link's status lines");
  for (const m of lines) assert.equal(m[1], "say(", m[2]);
});

test("applying the office page unhides the office parts and renames the tab", () => {
  const banner = { hidden: true };
  const classes = new Set();
  const doc = {
    title: "shop",
    body: { classList: { add: (c) => classes.add(c) } },
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === ".office-only" ? [banner] : []),
    createTreeWalker: () => ({ nextNode: () => null }),
  };
  applyOfficePage(doc);
  assert.equal(banner.hidden, false);
  assert.ok(classes.has("office"));
  assert.match(doc.title, /Town office/);
});

test("the office starts with captions and never reads or saves the shop's layout", () => {
  assert.match(page, /let stored = office \? "captions" : null;/);
  assert.match(page, /if \(!office\) try \{ stored = localStorage\.getItem\(LAYOUT_KEY\)/);
  assert.match(page, /const remember = \(value\) => \{ if \(!office\)/);
  assert.doesNotMatch(between("const remember", "</script>").split("\n").slice(1).join("\n"), /localStorage\.setItem/);
});

test("the offline copy saves the two new files", async () => {
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /"src\/ui\/places\.js"/);
  assert.match(sw, /"src\/ui\/try-it\.js"/);
  assert.match(page, /<script src="src\/ui\/places\.js"><\/script>\s*<script>/);
});

// ---------- the big caption comes back after Show ----------
function reveal({ top, bottom, active = null }) {
  const calls = [];
  const sandbox = {
    display: { getBoundingClientRect: () => ({ top, bottom }), scrollIntoView: (o) => calls.push(o) },
    document: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 79 }) }), activeElement: active },
    window: { innerHeight: 812 },
  };
  const src = between("function revealCaption(text) {", "// Sentence mode: the sentence so far");
  vm.runInNewContext(`${src}\nrevealCaption("Please sign here");`, sandbox);
  return calls;
}

test("a caption scrolled off the top is brought back, with a jump", () => {
  const calls = reveal({ top: -362, bottom: -102 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].block, "start");
  assert.equal(calls[0].behavior, "auto");
});

test("a caption half under the top bar or below the screen is brought back too", () => {
  assert.equal(reveal({ top: 20, bottom: 280 }).length, 1);
  assert.equal(reveal({ top: 700, bottom: 960 }).length, 1);
});

test("a caption already on screen does not move the page", () => {
  assert.equal(reveal({ top: 208, bottom: 468 }).length, 0);
});

test("someone part-way through typing is not yanked away; the sender of that text is", () => {
  const box = (value, tagName = "INPUT") => ({ tagName, value });
  assert.equal(reveal({ top: -362, bottom: -102, active: box("half a quest") }).length, 0);
  assert.equal(reveal({ top: -362, bottom: -102, active: box("Please sign here") }).length, 1);
  assert.equal(reveal({ top: -362, bottom: -102, active: box("") }).length, 1);
  assert.equal(reveal({ top: -362, bottom: -102, active: box("", "BUTTON") }).length, 1);
});

test("a signed word never moves the page: the signer is looking at the camera", () => {
  assert.match(page, /if \(label !== "signed"\) revealCaption\(text\);/);
});

// ---------- the office screen: nothing to scroll back and forth for ----------
const { fitCaption, showStaff, hintFor, fillHint } = globalThis.CounterPlaces;

// A caption box whose words need "needs" pixels at full size, in a box "room" pixels tall.
function captionBox(needs, room, earlier = 0) {
  const classes = new Set();
  let fit = 1;
  return {
    classes,
    get fit() { return fit; },
    style: { setProperty: (_, v) => { fit = Number(v); } },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    clientHeight: room,
    get scrollHeight() { return Math.max(room, needs * fit + (classes.has("fit-noearlier") ? 0 : earlier)); },
  };
}
const fitting = (box) => fitCaption({ getElementById: () => box });

test("a short caption keeps its full size", () => {
  const box = captionBox(120, 200);
  assert.equal(fitting(box), 1);
  assert.equal(box.classes.has("fit-noearlier"), false);
});

test("a long caption shrinks until it fits, dropping the earlier captions before it gets small", () => {
  const box = captionBox(300, 200, 60);
  const fit = fitting(box);
  assert.ok(fit < 0.8 && box.scrollHeight <= box.clientHeight, String(fit));
  assert.equal(box.classes.has("fit-noearlier"), true);
});

test("an endless caption stops at the smallest size and lets the box scroll", () => {
  const box = captionBox(5000, 200);
  const fit = fitting(box);
  assert.ok(fit > 0.3 && fit <= 0.35, String(fit));
});

function screenAt({ wide = true, top, bottom, active = null }) {
  const moves = [];
  const els = {
    ownerPhrases: { getBoundingClientRect: () => ({ top, bottom }) },
    display: { getBoundingClientRect: () => ({ top: 79, bottom: 273 }) },
  };
  showStaff({ getElementById: (id) => els[id], activeElement: active },
    { matchMedia: () => ({ matches: wide }), innerHeight: 720, scrollTo: (...a) => moves.push(a) }, "I need a form");
  return moves;
}

test("on a wide screen, a message brings the staff phrases back", () => {
  assert.deepEqual(screenAt({ top: -200, bottom: -50 }), [[0, 0]]);
  assert.deepEqual(screenAt({ top: 700, bottom: 850 }), [[0, 0]]);
  assert.deepEqual(screenAt({ top: 486, bottom: 634 }), []);
});

test("a narrow screen never jumps, and neither does a page someone else is typing on", () => {
  assert.deepEqual(screenAt({ wide: false, top: -200, bottom: -50 }), []);
  assert.deepEqual(screenAt({ top: -200, bottom: -50, active: { tagName: "INPUT", value: "half a quest" } }), []);
});

test("an unfinished phrase says what to do next", () => {
  assert.equal(hintFor("The fee is $", "Show to resident"), "Add the amount, then tap Show to resident.");
  assert.equal(hintFor("Please come back on…", "Show to resident"), "Add the day, then tap Show to resident.");
  assert.equal(hintFor("Where do I go for…", "Show to staff"), "Add what you need, then tap Show to staff.");
  const unfinished = [...OFFICE.ownerPhrases, ...OFFICE.customerPhrases].filter((p) => /[…$]$/.test(p));
  for (const p of unfinished) assert.doesNotMatch(hintFor(p, "Send"), /Finish the sentence/, p);
  assert.doesNotThrow(() => fillHint({ getElementById: () => null }, "ownerInput", "The fee is $"));
});

test("the office's words say who Show is for, that the pick is optional, and that the demo is a demo", () => {
  assert.match(page, /<button id="tryBtn"[^>]*>Try the demo<\/button>/);
  assert.equal(officeWords(page.match(/Share this screen[^<]*/)[0]), "Share this screen, or the resident uses their own phone.");
  const set = {};
  const el = (sel) => ({ set textContent(v) { set[sel] = v; }, setAttribute() {}, classList: { remove() {} }, appendChild() {} });
  applyOfficePage({
    body: { classList: { add() {} } }, querySelector: el, querySelectorAll: () => [],
    createTreeWalker: () => ({ nextNode: () => null }),
  });
  assert.equal(set["#ownerSend"], "Show to resident");
  assert.equal(set["#customerSend"], "Show to staff");
  assert.match(page, /id="prefTitle"[^>]*>[^<]*<span>Optional\./);
  for (const words of ["Smaller text", "Bigger text", "Flip caption"]) assert.ok(page.includes(`<span class="long">${words}</span>`), words);
});

test("one look for every page: no style is only for the shop or only for the office", () => {
  const css = page.slice(page.indexOf("<style>"), page.indexOf("</style>"));
  const own = css.match(/[^{}]*body\.office[^{}]*\{/g) || [];
  assert.deepEqual(own.map((s) => s.trim()), [":root:not(:has(body.office)) {"], "only the dark colors: the office stays light");
});

// ---------- "Try it" ----------
test("the walkthrough takes turns, uses real office phrases and ends with an answer", () => {
  assert.equal(STEPS.length, 4);
  assert.deepEqual(STEPS.map((s) => s.from), ["customer", "owner", "customer", "owner"]);
  assert.ok(OFFICE.customerPhrases.includes(STEPS[0].text));
  assert.ok(OFFICE.ownerPhrases.includes(STEPS[1].text));
  assert.match(STEPS[3].text, /Window 2/);
  assert.match(DONE_LINE, /Window 2/);
  assert.match(DEMO_LABEL, /made-up people/);
  for (const limit of [/prototype/i, /No Deaf person has tested it/, /does not replace an interpreter/, /not been checked/, /Claude/]) {
    assert.match(LIMITS, limit);
  }
});

test("both screens show the right thing after each step", () => {
  assert.deepEqual(stateAfter(0), { n: 0, screen: null, phone: [], next: STEPS[0] });
  assert.deepEqual(stateAfter(1).screen, { from: "customer", text: "I need a form" });
  assert.deepEqual(stateAfter(2).phone, [{ mine: true, text: "I need a form" }, { mine: false, text: "Please fill out this form" }]);
  assert.equal(stateAfter(4).next, null);
  assert.equal(stateAfter(99).n, 4);
  assert.equal(stateAfter(-1).n, 0);
  assert.equal(stateAfter(NaN).n, 0);
});

// A very small stand-in for the page, enough to click through the walkthrough.
function fakeDoc() {
  const byId = {};
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.listeners = {}; this.classes = new Set(); this.hidden = false; this.own = ""; this.attrs = {}; }
    set id(v) { this.elementId = v; byId[v] = this; }
    get id() { return this.elementId; }
    set className(v) { this.classes = new Set(String(v).split(" ").filter(Boolean)); }
    get className() { return [...this.classes].join(" "); }
    get classList() { return { toggle: (c, on) => (on ? this.classes.add(c) : this.classes.delete(c)) }; }
    set textContent(v) { this.own = String(v); this.children = []; }
    get textContent() { return this.own + this.children.map((c) => c.textContent).join(""); }
    append(...kids) { this.children.push(...kids); }
    setAttribute(k, v) { this.attrs[k] = v; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    click() { this.listeners.click?.(); }
    focus() {}
    scrollIntoView() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
    find(test) { return test(this) ? this : this.children.map((c) => c.find?.(test)).find(Boolean); }
  }
  const body = new El("body");
  const opener = new El("button");
  opener.id = "tryBtn";
  return {
    body, opener, byId,
    getElementById: (id) => byId[id] || null,
    createElement: (tag) => new El(tag),
    createTextNode: (text) => ({ textContent: text }),
    defaultView: { matchMedia: () => ({ matches: true }) },   // reduced motion: acted speech arrives at once
  };
}

test("clicking through the walkthrough shows both sides and never touches the real conversation", () => {
  const doc = fakeDoc();
  const never = () => assert.fail("the demo must not put anything on the real screen");
  mountTryIt(doc, { show: never, relay: never, lang: () => "en", labels: { owner: { en: "Staff says:" }, customer: { en: "Resident says:" } } });
  doc.opener.click();
  const dialog = doc.byId.tryIt;
  assert.equal(dialog.open, true);
  const cls = (name) => dialog.find((el) => el.classes?.has(name));
  const button = (label) => dialog.find((el) => el.tag === "button" && el.textContent === label);
  for (const [i, step] of STEPS.entries()) {
    assert.match(cls("try-ask").textContent, new RegExp(`^Step ${i + 1} of 4`));
    button(step.button).click();
    assert.equal(cls("try-msg").textContent, step.text);
    assert.match(cls("try-msgs").textContent, new RegExp(step.text.replace(/[.?]/g, "\\$&")));
  }
  assert.equal(cls("try-ask").textContent, DONE_LINE);
  assert.equal(cls("try-end").hidden, false);
  let side = "", focused = false;
  doc.querySelector = (s) => ({ click: () => { side = s; } });
  doc.byId.customerInput = { value: "draft", focus: () => { focused = true; } };
  button("Try typing as Resident").click();
  assert.equal(dialog.open, false);
  assert.equal(side, '.side-tabs [data-side="customer"]');
  assert.equal(focused, true);
  assert.equal(doc.byId.customerInput.value, "draft");
  doc.opener.click();
  for (const step of STEPS) button(step.button).click();
  button("Play again").click();
  assert.match(cls("try-ask").textContent, /^Step 1 of 4/);
  assert.equal(cls("try-msgs").textContent, "");
  button("Close").click();
  assert.equal(dialog.open, false);
});

test("the walkthrough's code never speaks, saves or sends", async () => {
  const code = await readFile(new URL("../src/ui/try-it.js", import.meta.url), "utf8");
  assert.doesNotMatch(code, /speechSynthesis|localStorage|fetch\(|talk\??\.show|talk\??\.relay/);
});

test("the office starts with tap or type instructions, and nothing is read aloud until someone turns it on", () => {
  const speak = { checked: false };
  applyOfficePage({
    body: { classList: { add() {} } }, querySelector: (s) => s === "#speakToggle" ? speak : null,
    querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }),
  });
  assert.equal(speak.checked, false);
  assert.match(page, /<input type="checkbox" id="speakToggle" autocomplete="off"> /);
  assert.match(page, /<span>Staff<\/span><strong>Talk, tap or type<\/strong>/);
  assert.match(officeWords(page), /<span>Deaf resident<\/span><strong>Read, then answer<\/strong>/);
  assert.match(page, /#display:has\(#message:empty\):has\(#interim:empty\) #sides \{[^}]*display: grid;/);
});

test("a few phrases show first, the interpreter one always, and one tap opens the rest", () => {
  const { OFFICE: o, foldPhrases } = globalThis.CounterPlaces;
  for (const p of o.firstPhrases) assert.ok([...o.ownerPhrases, ...o.customerPhrases].includes(p), p);
  assert.ok(o.firstPhrases.includes("I need a sign language interpreter"));
  const El = () => { const c = new Set(), on = []; return { children: [], attrs: {}, textContent: "", c, appendChild(k) { this.children.push(k); }, setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener: (t, f) => on.push(f), click: () => on.forEach((f) => f()), classList: { add: (x) => c.add(x), contains: (x) => c.has(x), toggle: (x, y) => y ? c.add(x) : c.delete(x) } }; };
  const lists = {}; for (const [id, words] of [["ownerPhrases", o.ownerPhrases], ["customerPhrases", o.customerPhrases]]) { lists[id] = El(); for (const w of words) { const b = El(); b.textContent = w; lists[id].children.push(b); } }
  foldPhrases({ getElementById: (id) => lists[id], createElement: El, body: { classList: { contains: (c) => c === "office" } } });
  for (const l of Object.values(lists)) {
    const more = l.children.at(-1);
    assert.equal(l.children.filter((b) => !b.c.has("extra")).length, 7, "six phrases and the button");
    assert.equal(more.attrs["aria-expanded"], "false"); more.click();
    assert.ok(l.c.has("open")); assert.equal(more.attrs["aria-expanded"], "true"); assert.equal(more.textContent, "Fewer phrases");
  }
});

test("the panel's words are readable on both speakers' colors (4.5:1), and the name says who spoke", () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [fg, bg] of [["#ffffff", "#00694b"], ["#dff2ea", "#00694b"], ["#ffe1e3", "#00694b"], ["#17211d", "#ffd23f"], ["#3a3208", "#ffd23f"], ["#4d430f", "#ffd23f"], ["#8c1722", "#ffd23f"]]) assert.ok(ratio(fg, bg) >= 4.5, fg + " on " + bg);
  assert.match(page, /\.app:has\(#who\.owner\) \{ --say: var\(--green\)/); assert.match(page, /\.app:has\(#who\.customer\) \{ --say: var\(--yellow\)/); assert.match(page, /--green: #00694b; --yellow: #ffd23f;/);
});

test("showing the camera moves focus into view without starting a camera", () => {
  const calls = [];
  const box = { scrollIntoView: (opts) => calls.push(opts), focus: (opts) => calls.push(opts) };
  globalThis.CounterPlaces.revealCamera({ getElementById: (id) => id === "camBox" ? box : null }, { CounterScroll: () => "auto" });
  assert.equal(box.tabIndex, -1);
  assert.deepEqual(calls, [{ behavior: "auto", block: "start" }, { preventScroll: true }]);
});

test("the resident shortcut opens the phone link, never stops a waiting or connected phone", () => {
  for (const state of ["off", "waiting", "1 phone"]) {
    const calls = [];
    const elements = {
      more: { contains: () => true, open: false },
      phoneCard: { scrollIntoView: ({ behavior }) => calls.push(behavior), focus: () => calls.push("focus") },
      phoneBtn: { click: () => calls.push("start") }, phoneState: { textContent: state },
    };
    globalThis.CounterPlaces.openPhone({ getElementById: (id) => elements[id] }, { CounterScroll: () => "auto" });
    assert.equal(elements.more.open, true);
    assert.deepEqual(calls, state === "off" ? ["start", "auto", "focus"] : ["auto", "focus"]);
  }
});

test("the phone expands all replies, then returns to the latest message and keeps typing focus", () => {
  const doc = fakeDoc(), more = doc.createElement("button"), list = doc.createElement("div");
  const classes = new Set();
  Object.assign(doc.byId, { pMore: more, pPhrases: list, pMsgs: { scrollHeight: 512 } });
  Object.defineProperty(list, "classList", { value: {
    contains: (name) => classes.has(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
  } });
  more.focus = () => { doc.activeElement = more; };
  globalThis.CounterPlaces.phoneReplies(doc);
  more.click();
  assert.equal(more.attrs["aria-expanded"], "true");
  assert.equal(more.textContent, "Fewer phrases");
  assert.ok(classes.has("expanded"));
  const phrase = { tagName: "BUTTON", matches: () => true };
  doc.activeElement = phrase;
  list.listeners.click({ target: phrase });
  assert.equal(doc.activeElement, more);
  assert.equal(more.attrs["aria-expanded"], "false");
  assert.equal(more.textContent, "More phrases");
  assert.equal(doc.byId.pMsgs.scrollTop, 512);
  more.click();
  const input = doc.createElement("input");
  doc.activeElement = input;  // the unfinished phrase has already focused the typing box
  list.listeners.click({ target: phrase });
  assert.equal(doc.activeElement, input);
  assert.ok(!classes.has("expanded"));
});

test("the demo marks exactly one turn, describes its action, and resets progress on replay", () => {
  const doc = fakeDoc();
  mountTryIt(doc);
  doc.opener.click();
  const find = (name) => doc.byId.tryIt.find((el) => el.classes?.has(name));
  const bars = find("try-progress").children;
  for (const [i, step] of STEPS.entries()) {
    assert.equal(bars.filter((el) => el.classes.has("complete")).length, i);
    assert.ok(bars[i].classes.has("current"));
    assert.equal(find("try-phone").classes.has("turn"), step.from === "customer");
    assert.equal(find("try-office").classes.has("turn"), step.from === "owner");
    const action = find("turn").find((el) => el.tag === "button");
    assert.equal(action.attrs["aria-describedby"], "tryAsk");
    action.click();
  }
  assert.ok(bars.every((el) => el.classes.has("complete")));
  assert.ok(!find("turn"));
  doc.byId.tryIt.find((el) => el.textContent === "Play again").click();
  assert.ok(bars[0].classes.has("current"));
  assert.ok(!bars.some((el) => el.classes.has("complete")));
});

test("an unfinished phrase is caught however it is left, and a finished one goes through (fault 5)", () => {
  const { unfinished } = globalThis.CounterPlaces, list = OFFICE.ownerPhrases.concat(OFFICE.customerPhrases);
  for (const half of ["The fee is $", "the fee is ", "Please come back on ", "Please come back on.", "Where do I go for ", "Where do I go for?"]) assert.ok(unfinished(half, list), half);
  for (const whole of ["The fee is $5", "Please come back on Monday", "Where do I go for a form?", "Yes", "The fee is waived", ""]) assert.equal(unfinished(whole, list), null, whole);
});

test("the set lines with a gap: money and days are put in, anything else stays quoted as typed", () => {
  const { fillGap } = globalThis.CounterPlaces;
  assert.equal(fillGap("The fee is $1,250.00", "es", {}), "La tarifa es de $1,250.00");
  assert.equal(fillGap("The fee is $12", "zh", {}), "费用是 $12");
  assert.equal(fillGap("The fee is $12 or free with a card", "es", {}), null, "more than an amount: no half translation");
  assert.equal(fillGap("Please come back on friday.", "es", {}), "Por favor, vuelva el viernes");
  assert.equal(fillGap("Please come back on Friday", "zh", {}), "请在星期五再来");
  assert.equal(fillGap("Please come back on 1/5", "es", {}), null, "a date that reads two ways is left to the English");
  assert.equal(fillGap("Please come back on January 5", "es", {}), "Por favor, vuelva el «January 5»");
  assert.equal(fillGap("Where do I go for a dog licence?", "zh", {}), "“a dog licence”在哪里办？");
  assert.equal(fillGap("Do you have milk?", "es", { milk: "Leche" }), "¿Tiene leche?");
  assert.equal(fillGap("Where do I go for ", "es", {}), null);
  assert.equal(fillGap("The fee is waived", "es", {}), null);
  const gaps = [...OFFICE.ownerPhrases, ...OFFICE.customerPhrases, "Total is $", "Where is…", "Do you have…", "I'm looking for…"].filter((p) => /[…$]$/.test(p));
  for (const p of gaps) for (const lang of ["es", "zh"]) assert.ok(fillGap(p.replace("…", " ") + "5", lang, {}), `${lang}: ${p}`);
});

test("interpreter clues prompt clarification without assigning intent", () => {
  const instruction = between('<div id="interpreterStep"', '</div>');
  assert.match(instruction, /Interpreter help\?[\s\S]*Check what the resident wants[\s\S]*does not book interpreters/);
  assert.doesNotMatch(instruction, /Interpreter requested|\[Blank/i);
  const rule = between('if (OFFICE && from === "customer") {', 'if (!growing) cueNewCaption();');
  const hint = { hidden: true };
  const show = (text, from = "customer", office = true) =>
    vm.runInNewContext(rule, { OFFICE: office, from, text, $: () => hint });
  for (const words of [
    "Could someone interpret for me?", "Please arrange ASL interpreting", "I do not need an interpreter",
    "I need a sign language interpreter", "Necesito un intérprete", "我需要一位手语翻译",
    "Can you call someone to translate between ASL and English?",
    "Please get me a sign language interptr.",
    "I need a person to sign what the clerk says for me.",
    "An ASL translator, please.", "Can you translate this into sign language?",
    "Where can I get an A.S.L. translator?", "Can you find somebody fluent in ASL?",
    "Can someone who knows American Sign Language help me?",
    "Please get me a signer to relay this conversation",
    "Could someone sign what she said?", "Can you sign what they are asking?"
  ]) {
    show(words);
    assert.equal(hint.hidden, false, words);
    show("Thank you");
    assert.equal(hint.hidden, true, "a new resident message dismisses the reminder");
  }
  for (const words of [
    "Please get me a signer to sign this form.",
    "Can you translate my form?", "Where do I sign the paperwork?", "Can you sign what I printed?",
    "I study ASL. Can you translate this form into French?", "Where is the sign language class?"
  ]) {
    show(words);
    assert.equal(hint.hidden, true, words);
  }
  show("interpreter", "owner");
  assert.equal(hint.hidden, true, "staff words never trigger a reminder");
  show("interpreter", "customer", false);
  assert.equal(hint.hidden, true, "the shop never shows office instructions");
});
