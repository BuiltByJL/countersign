// What a person sees, in a real browser: the faults strangers hit on the live page on Dec 24, 2026.
// Skipped where Playwright isn't installed. How to run them: tests/helpers/browser.mjs.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startBrowser, inView } from "./helpers/browser.mjs";

const SKIP = chromium ? false : "Playwright isn't installed (tests/helpers/browser.mjs says how to run these)";
const OFFICE = "?place=office";
let browser;
before(async () => { if (!SKIP) browser = await startBrowser(); });
after(async () => { await browser?.stop(); });
const screen = (name, run) => test(name, { skip: SKIP }, run);

const blockCaptions = async (tab) => {
  await tab.click("#listenBtn");
  await tab.evaluate(() => { window.heard.onerror({ error: "not-allowed" }); window.heard.onend(); });
};

// All tabs share a new test profile. Start fresh, then carry a real customer choice between pages.
screen("Clear forgets the visitor's sign reading layout in both the shop and the office", async () => {
  const saved = tab => tab.evaluate(() => localStorage.getItem("countersign.layout"));
  const fresh = await browser.open(OFFICE);
  assert.equal(await saved(fresh), null);
  await fresh.click("#more > summary");
  await fresh.click("#clearVisit");
  assert.equal(await saved(fresh), null, "an empty office visit creates no layout setting");
  await fresh.close();

  for (const address of [OFFICE, ""]) {
    const shop = await browser.open("");
    assert.equal(await shop.isVisible("#camBox"), true, "the shop starts with sign reading open");
    await shop.click("#customer #signToggle");
    assert.equal(await saved(shop), "captions", "the visitor can change the saved layout");
    if (address === OFFICE) {
      await shop.click("#customer #signToggle");
      assert.equal(await saved(shop), "classic");
    }
    await shop.close();

    const tab = await browser.open(address);
    assert.equal(await saved(tab), address === OFFICE ? "classic" : "captions");
    assert.equal(await tab.isVisible("#camBox"), false, "the office ignores the shop choice, the shop remembers it");
    await tab.fill("#customerInput", "Visitor message");
    await tab.click("#customerSend");
    await tab.click("#clearBtn");
    assert.equal(await saved(tab), null, "Clear removes the visitor's layout choice");
    assert.equal(await tab.isVisible("#camBox"), address !== OFFICE);
    assert.equal(await tab.textContent("#message"), "");
    await tab.close();
  }
});

screen("fault 1: the first screen says it is for Deaf people, at every width", async () => {
  for (const [address, words] of [[OFFICE, /Deaf residents/], ["", /Deaf customers/]]) {
    for (const width of [320, 375, 768, 1024, 1280]) {
      const tab = await browser.open(address, width);
      assert.match(await tab.textContent(".tagline"), words);
      assert.ok(await inView(tab, ".tagline"), `${address || "shop"} at ${width}`);
      await tab.close();
    }
  }
});

screen("fault 2: when captions can't start, the reason and Type instead are on the screen", async () => {
  for (const [width, height] of [[375, 667], [768, 1024], [1280, 800]]) {
    const tab = await browser.open(OFFICE, width, height);
    await blockCaptions(tab);
    assert.match(await tab.textContent("#speechStatus"), /blocked/);
    assert.ok(await inView(tab, "#speechStatus"), `reason at ${width}`);
    assert.ok(await inView(tab, "#typeInstead"), `Type instead at ${width}`);
    await tab.click("#typeInstead");
    await tab.waitForTimeout(500);
    assert.equal(await tab.evaluate(() => document.activeElement.id), "ownerInput");
    assert.ok(await inView(tab, "#ownerInput"), `typing box at ${width}`);
    await tab.close();
  }
});

const phrase = (tab, side, words) => tab.locator(`#${side}Phrases button`, { hasText: words }).first().click();
const pickSide = async (tab, side) => { if (await tab.isVisible(".side-tabs")) await tab.click(`.side-tabs button[data-side="${side}"]`); };
const customerSays = async (tab, words) => { await pickSide(tab, "customer"); await tab.fill("#customerInput", words); await tab.click("#customerSend"); };
// The counter and a phone, joined through the pretend phone link.
async function pair(address = OFFICE) {
  const counter = await browser.open(address);
  await counter.click("#phoneShortcut");
  await counter.waitForSelector("#qr svg");
  const phone = await browser.open(await counter.textContent("#joinLink"), 375);
  await phone.waitForSelector('#pState[data-state="connected"]');
  return { counter, phone, close: async () => { await phone.close(); await counter.close(); } };
}

screen("fault 3: the captions problem leaves the big panel with the next message, and with Clear", async () => {
  const tab = await browser.open(OFFICE);
  await blockCaptions(tab);
  assert.ok(await inView(tab, "#capStopped"), "it does show at first");
  await phrase(tab, "owner", "One moment");
  assert.equal(await tab.isVisible("#capStopped"), false, "under a new message");
  await blockCaptions(tab);
  await tab.click("#clearBtn");
  assert.equal(await tab.isVisible("#capStopped"), false, "after Clear");
  assert.equal(await tab.isVisible("#typeInstead"), false);
  await tab.close();
});

screen("fault 4: the demo is a filled button on the first screen, with no made-up time on it", async () => {
  for (const width of [320, 375, 768, 1280]) {
    const tab = await browser.open(OFFICE, width);
    assert.ok(await inView(tab, "#tryBtn"), `at ${width}`);
    assert.doesNotMatch(await tab.textContent("#tryBtn"), /\d|second/);
    const [button, page] = await tab.evaluate(() => ["#tryBtn", "header.bar"].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor));
    assert.notEqual(button, page);
    await tab.close();
  }
});

screen("fault 5: an unfinished phrase stays in the box and says what to add, on the counter and the phone", async () => {
  const { counter, phone, close } = await pair();
  await counter.click(".unfold[aria-controls=ownerPhrases]");
  for (const [words, hint] of [["The fee is $", /Add the amount/], ["Please come back on", /Add the day/]]) {
    await phrase(counter, "owner", words);
    await counter.click("#ownerSend");
    assert.equal(await counter.textContent("#message"), "", words);
    assert.match(await counter.textContent("#ownerInput-hint"), hint);
  }
  await counter.fill("#ownerInput", "The fee is $12");
  await counter.press("#ownerInput", "Enter");
  assert.equal(await counter.textContent("#message"), "The fee is $12");
  await phone.click("#pMore");
  await phone.locator("#pPhrases button", { hasText: "Where do I go for" }).click();
  await phone.click("#pSend");
  assert.equal(await phone.locator("#pMsgs li.me").count(), 0);
  assert.match(await phone.textContent("#pInput-hint"), /Add what you need, then tap Send/);
  await close();
});

screen("faults 6 and 7: Spanish reaches the phone and the resident's own buttons, marked as unchecked", async () => {
  const { counter, phone, close } = await pair();
  await counter.click("#langEs");
  assert.match(await counter.locator("#customerPhrases button", { hasText: "I need a form" }).textContent(), /Necesito un formulario/);
  assert.equal(await counter.locator("#customerPhrases button:not(.unfold):not(:has(.second[lang=es]))").count(), 0, "every phrase");
  assert.equal(await counter.locator("#prefChoices button:not(:has(.second[lang=es]))").count(), 0, "every way to talk");
  assert.ok(await inView(counter, ".customer .unchecked"));
  assert.match(await counter.textContent(".customer .unchecked"), /Nobody has checked this Spanish/);
  await phrase(counter, "owner", "Please fill out this form");
  await phone.waitForSelector("#pMsgs li.them .second");
  assert.equal(await phone.textContent("#pMsgs li.them .second"), "Por favor, complete este formulario");
  assert.match(await phone.textContent("#pMsgs li.them"), /Please fill out this form/);
  assert.match(await phone.textContent("#phoneApp .unchecked"), /Nobody has checked this Spanish/);
  assert.ok(await phone.locator("#pPhrases .second[lang=es]").count() > 5);
  await counter.click("#langEn");
  await phone.waitForFunction(() => !document.querySelector("#pPhrases .second"));
  assert.equal(await counter.locator("#customerPhrases .second").count(), 0);
  assert.equal(await counter.isVisible(".customer .unchecked"), false);
  await close();
});

screen("the fee, the day and 'Where do I go for' have Spanish and Chinese once filled in", async () => {
  const tab = await browser.open(OFFICE);
  await tab.click("#langEs");
  for (const [words, es] of [["The fee is $12.50", "La tarifa es de $12.50"], ["Please come back on Monday", "Por favor, vuelva el lunes"], ["Where do I go for a parking permit?", "¿Adónde voy para «a parking permit»?"]]) {
    await tab.fill("#ownerInput", words);
    await tab.click("#ownerSend");
    await tab.waitForFunction((t) => document.getElementById("zh").textContent === t, es);
  }
  await tab.close();
});

screen("fault 8: Clear warns about other tabs and phone messages, then returns to English", async () => {
  const { counter, phone, close } = await pair();
  await counter.click("#langEs");
  await phrase(counter, "owner", "Please sign here");
  assert.match(await counter.textContent("#clearBtn"), /Clear and end phone chat/, "said before the tap");
  await counter.click("#clearBtn");
  assert.ok(await inView(counter, "#clearedNote"));
  assert.equal(await counter.textContent("#clearedNote"), "Cleared this tab. Check other tabs before the next visit. Phone chat ended. Messages may remain on an offline or powered-off phone or a closed page. Saved signs stay in this browser.");
  assert.equal(await counter.getAttribute("#langEn", "aria-pressed"), "true");
  assert.equal(await counter.textContent("#clearWord"), "Clear");
  await phone.waitForSelector('#pState[data-state="disconnected"]');
  assert.match(await phone.textContent("#pMsgs"), /ended this chat\. Messages cleared from this page\. To keep talking, ask for a new code/);
  await close();
});

screen("a mention prompts staff to check the resident’s wishes without assuming intent", async () => {
  const tab = await browser.open(OFFICE, 375);
  await pickSide(tab, "customer");
  await phrase(tab, "customer", "I need a sign language interpreter");
  await pickSide(tab, "staff");
  assert.ok(await inView(tab, "#interpreterStep"));
  assert.match(await tab.textContent("#interpreterStep"), /Interpreter help\?[\s\S]*office’s interpreter procedure/);
  await pickSide(tab, "customer");
  await tab.fill("#customerInput", "I do not need an interpreter");
  await tab.press("#customerInput", "Enter");
  await pickSide(tab, "staff");
  assert.doesNotMatch(await tab.textContent("#interpreterStep"), /Interpreter requested/i);
  await tab.click("#clearBtn");
  assert.equal(await tab.isVisible("#interpreterStep"), false);
  await tab.close();
});

screen("fault 10: the phone box says how messages travel", async () => {
  const tab = await browser.open(OFFICE);
  assert.match(await tab.textContent("#phoneCard"), /Messages are encrypted\. A free public service, PeerJS, helps the two devices find each other, and on some networks it also passes the encrypted messages along/);
  await tab.close();
});

screen("fault 11: older lines on the panel say who said them", async () => {
  const tab = await browser.open(OFFICE);
  await customerSays(tab, "I need a form");
  await phrase(tab, "owner", "Yes");
  await customerSays(tab, "Thank you");
  assert.deepEqual(await tab.locator("#earlier p").allTextContents(), ["Resident I need a form", "Staff Yes"]);
  await tab.close();
});

screen("faults 12 and 13: one honest name for sign reading, and More lists only what is in it", async () => {
  const tab = await browser.open(OFFICE);
  assert.doesNotMatch(await tab.evaluate(() => document.body.innerText), /camera view/i);
  assert.equal(await tab.isVisible("#camBox"), false);
  assert.equal(await tab.textContent("#more summary span"), "Conversation, notes, read aloud");
  await tab.click("#signToggle");
  assert.ok(await tab.isVisible("#camBox"));
  assert.match(await tab.textContent("#signsTitle"), /experimental/);
  assert.match(await tab.textContent("#more summary span"), /read aloud.*sign reader settings/);
  await tab.click("#more > summary");
  assert.ok(await tab.isVisible("#speakToggle"));
  assert.ok(await tab.isVisible("#readerTitle"));
  await tab.close();
});

screen("the turn is clear: after each message, 'Your turn' is on the other person's side only", async () => {
  for (const width of [375, 1280]) {
    const tab = await browser.open(OFFICE, width);
    const turns = () => tab.locator(".your-turn:visible").evaluateAll((all) => all.map((el) => el.dataset.turn));
    assert.deepEqual(await turns(), [], "nobody has spoken");
    await phrase(tab, "owner", "One moment");
    assert.deepEqual(await turns(), ["customer"], `staff spoke, at ${width}`);
    await customerSays(tab, "Thank you");
    assert.deepEqual(await turns(), ["staff"], `resident spoke, at ${width}`);
    await tab.click("#clearBtn");
    assert.deepEqual(await turns(), []);
    await tab.close();
  }
});

screen("on a small phone the typing box is always on the screen, on both sides", async () => {
  for (const address of [OFFICE, ""]) {
    const tab = await browser.open(address, 375);
    assert.ok(await inView(tab, "#ownerInput"), "staff");
    await pickSide(tab, "customer");
    assert.ok(await inView(tab, "#customerInput"), "customer");
    await tab.close();
  }
});

screen("on a small phone, what an unfinished phrase needs is on the screen with the box", async () => {
  const tab = await browser.open(OFFICE, 375);
  await tab.click(".unfold[aria-controls=ownerPhrases]");
  await phrase(tab, "owner", "The fee is $");
  await tab.click("#ownerSend");
  assert.ok(await inView(tab, "#ownerInput-hint"));
  assert.ok(await inView(tab, "#ownerInput"));
  assert.ok((await tab.locator("#ownerInput").boundingBox()).width > 180, "room to type");
  await tab.close();
});

screen("the flipped caption keeps clear of the panel's own buttons", async () => {
  const tab = await browser.open(OFFICE);
  for (const words of ["I need a form", "Where do I bring it?", "Can I pay by card at this window or at another one?"]) await customerSays(tab, words);
  await tab.click("#flipBtn");
  const [words, tools] = await tab.evaluate(() => ["#earlier", ".caption-tools"].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(words.bottom <= tools.top + 1, `${words.bottom} against ${tools.top}`);
  await tab.close();
});

// ---------- what a cold tester ran into on Dec 24 ----------
screen("the big words are on the screen after every message, however far down the page is", async () => {
  for (const width of [375, 1280]) {
    const { counter, phone, close } = await pair();
    await counter.setViewportSize({ width, height: width < 700 ? 667 : 800 });
    await counter.click(".unfold[aria-controls=ownerPhrases]");
    await counter.locator("#ownerInput").scrollIntoViewIfNeeded();
    await counter.fill("#ownerInput", "The fee is $12");
    await counter.press("#ownerInput", "Enter");
    assert.ok(await inView(counter, "#message"), `staff typed, at ${width}`);
    await counter.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await phone.fill("#pInput", "Thank you");
    await phone.click("#pSend");
    await counter.waitForFunction(() => document.getElementById("message").textContent === "Thank you");
    assert.ok(await inView(counter, "#message"), `from the phone, at ${width}`);
    await counter.mouse.wheel(0, 250);
    await counter.waitForTimeout(200);
    assert.ok(await counter.evaluate(() => scrollY) > 100 && await inView(counter, "#message"), `after scrolling, at ${width}`);
    await close();
  }
});

screen("once a phone joins, the counter is back at the words with the staff box ready", async () => {
  const counter = await browser.open(OFFICE, 375);
  await pickSide(counter, "customer");
  await counter.click("#phoneShortcut");
  await counter.waitForSelector("#qr svg");
  const phone = await browser.open(await counter.textContent("#joinLink"), 375);
  await phone.waitForSelector('#pState[data-state="connected"]');
  await counter.waitForTimeout(100);
  assert.ok(await inView(counter, "#ownerInput"));
  await phone.close();
  await counter.close();
});

screen("Clear leaves nothing half-typed for the next person, and its note goes at the next key", async () => {
  const tab = await browser.open(OFFICE);
  await phrase(tab, "owner", "Yes");
  await tab.fill("#customerInput", "My case number is 555");
  await tab.fill("#ownerInput", "Your case");
  await tab.click("#clearBtn");
  assert.equal(await tab.inputValue("#customerInput") + await tab.inputValue("#ownerInput"), "");
  assert.ok(await inView(tab, "#clearedNote"));
  await tab.keyboard.press("Tab");
  assert.equal(await tab.isVisible("#clearedNote"), false);
  await tab.close();
});

screen("choosing Type instead puts the captions warning away, and so does Stop", async () => {
  for (const next of ["#typeInstead", "#listenBtn"]) {
    const tab = await browser.open(OFFICE, 375);
    await tab.click("#listenBtn");           // the pretend service never answers, like an unanswered question
    await tab.waitForSelector("#typeInstead", { timeout: 6000 });
    await tab.click(next);
    assert.equal(await tab.isVisible("#captionHelp"), false, next);
    assert.equal(await tab.textContent("#listenBtn"), "Start live captions");
    await tab.close();
  }
});

screen("keyboard only: whatever has the focus is in view, never under the panel or the typing row", async () => {
  for (const [address, width] of [[OFFICE, 375], [OFFICE, 1280], ["", 375]]) {
    const tab = await browser.open(address, width);
    await phrase(tab, "owner", "Yes");
    await tab.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    const hidden = [];
    for (let i = 0; i < 45; i++) {
      await tab.keyboard.press("Tab");
      const lost = await tab.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2;
        const seen = [r.top + 3, r.bottom - 3].every((y) => { const at = document.elementFromPoint(x, y); return at && (el.contains(at) || at.contains(el)); });
        return seen || r.height > innerHeight / 2 ? null : el.id || el.textContent.slice(0, 30);
      });
      if (lost) hidden.push(lost);
    }
    assert.deepEqual(hidden, [], `${address || "shop"} at ${width}`);
    await tab.close();
  }
});

screen("keyboard only: the first Tab offers the resident's side; a tap on a half of the panel goes there too", async () => {
  const tab = await browser.open(OFFICE, 375);
  await tab.keyboard.press("Tab");
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), "Go to the resident's side");
  await tab.keyboard.press("Enter");
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), "Yes");
  await tab.click('.side-tabs [data-side="staff"]');
  await tab.click("#sides > div:last-child");
  assert.ok(await tab.isVisible("#customerInput"));
  await tab.close();
});

// ---------- the second cold check, Dec 24 ----------
const more = (side) => `.unfold[aria-controls=${side}Phrases]`;

screen("Clear leaves nothing of the last person: words, notes, flip, size, side, scroll, storage, undo, back button", async () => {
  const secret = "case 90210";
  for (const [address, width] of [[OFFICE, 375], [OFFICE, 1024], ["", 1024]]) {
    const tab = await browser.open(address, width), at = `${address || "shop"} at ${width}`;
    const looks = async () => {
      const phrases = await tab.locator(".phrases.open").count();
      assert.equal(await tab.textContent("#message"), "", at);
      // The empty panel fits differently with the Clear notice. Compare the same visible words.
      await phrase(tab, "owner", "Yes");
      assert.equal(await tab.textContent("#message"), "Yes", at);
      assert.ok(await inView(tab, "#message"), at);
      return { size: await tab.$eval("#message", el => getComputedStyle(el).fontSize), phrases };
    };
    const before = await looks();
    await tab.click("#more > summary");
    await tab.click("#notes");
    await tab.keyboard.type(secret);
    await tab.click("#notesShow");
    await customerSays(tab, secret);
    await tab.click("#customerInput");
    await tab.keyboard.type(secret);     // typed key by key, so there is something to undo
    await tab.click(more("customer"));
    await tab.click("#langEs");
    for (const id of ["#smallerBtn", "#biggerBtn", "#smallerBtn", "#smallerBtn", "#flipBtn"]) await tab.click(id);
    assert.ok(await tab.locator("#display.flipped").count());
    await tab.click("#clearBtn");
    const after = await tab.evaluate((words) => ({
      page: document.documentElement.outerHTML.includes(words) || document.body.innerText.includes(words),
      typed: [...document.querySelectorAll("input:not([type=checkbox], [type=file]), textarea")].map((el) => el.value).join(""),
      stored: (JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href + document.cookie).includes(words),
      flipped: !!document.querySelector("#display.flipped"), pressed: document.getElementById("flipBtn").getAttribute("aria-pressed"),
      lang: document.querySelector(".lang [aria-pressed=true]").id, side: document.querySelector(".app").dataset.side, scroll: scrollY, more: document.getElementById("more").open,
    }), secret);
    assert.deepEqual(after, { page: false, typed: "", stored: false, flipped: false, pressed: "false", lang: "langEn", side: "staff", scroll: 0, more: false }, at);
    assert.deepEqual(await looks(), before, at);
    await tab.click("#more > summary");
    for (const id of ["ownerInput", "customerInput", "notes"]) {
      if (id === "customerInput") await pickSide(tab, "customer"); else if (width < 900) await pickSide(tab, "staff");
      await tab.click("#" + id);
      for (const keys of ["ControlOrMeta+z", "ControlOrMeta+z", "ControlOrMeta+Shift+z", "ControlOrMeta+Shift+z", "ControlOrMeta+Shift+z"]) {
        await tab.keyboard.press(keys);
        assert.equal(await tab.inputValue("#" + id), "", `${id}: undo and redo bring nothing back, ${at}`);
      }
    }
    await pickSide(tab, "staff");
    await tab.goto("about:blank");
    await tab.goBack({ waitUntil: "load" });
    await tab.waitForTimeout(200);
    assert.equal(await tab.evaluate((words) => document.documentElement.outerHTML.includes(words) || [...document.querySelectorAll("input, textarea")].some((el) => el.value.includes(words)), secret), false, "nor does the back button");
    await phrase(tab, "owner", "One moment");
    assert.equal(await tab.locator("#display.flipped").count(), 0, "the next message is the right way up");
    await tab.close();
  }
});

screen("after Clear the boxes work as before: Enter, the hint, a phrase to finish", async () => {
  const tab = await browser.open(OFFICE);
  await phrase(tab, "owner", "Yes");
  await tab.click("#clearBtn");
  await tab.click(more("owner"));
  await phrase(tab, "owner", "The fee is $");
  assert.equal(await tab.evaluate(() => document.activeElement.id), "ownerInput");
  await tab.keyboard.press("Enter");
  assert.match(await tab.textContent("#ownerInput-hint"), /Add the amount/);
  await tab.keyboard.type("12");
  await tab.keyboard.press("Enter");
  assert.equal(await tab.textContent("#message"), "The fee is $12");
  await tab.click("#customerInput");
  await tab.keyboard.type("Thank you");
  await tab.keyboard.press("Enter");
  assert.equal(await tab.textContent("#message"), "Thank you");
  await tab.close();
});

screen("Clear stops live captions, and words the browser hands over late never show", async () => {
  const tab = await browser.open(OFFICE);
  await tab.click("#listenBtn");
  await tab.evaluate(() => { window.heard.onstart(); window.heard.stop = () => {}; window.said = (text) => window.heard.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] }); window.said("Hello"); });
  assert.equal(await tab.textContent("#message"), "Hello");
  await tab.click("#clearBtn");
  await tab.evaluate(() => window.said("Your case number is 90210"));
  assert.equal(await tab.textContent("#message"), "");
  await tab.waitForFunction(() => document.getElementById("listenBtn").textContent === "Start live captions" && !document.getElementById("listenBtn").disabled);
  await tab.close();
});

screen("Clear stops the camera and takes away the last person's photo and signed words", async () => {
  const tab = await browser.open("");
  await tab.evaluate(() => {
    document.getElementById("camPhoto").src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    document.getElementById("wordHeard").textContent = "Just read: water";
    document.getElementById("teachWord").value = "Maria";
  });
  await phrase(tab, "owner", "Yes");
  await tab.click("#clearBtn");
  assert.deepEqual(await tab.evaluate(() => [document.getElementById("camPhoto").getAttribute("src"), document.getElementById("wordHeard").textContent, document.getElementById("teachWord").value]), [null, "", ""]);
  await tab.close();
});

screen("on a phone, Your turn is on the screen after every message, and from far down the page", async () => {
  for (const height of [667, 812]) {
    const tab = await browser.open(OFFICE, 375, height);
    const seen = (who) => inView(tab, `.side-tabs .your-turn[data-turn=${who}]`);
    await tab.click(more("owner"));
    await tab.fill("#ownerInput", "The fee is $25");
    await tab.click("#ownerSend");
    assert.ok(await seen("customer"), `typed, ${height}`);
    await tab.mouse.move(180, height - 200);
    await tab.mouse.wheel(0, 500);
    await tab.waitForTimeout(200);
    assert.ok(await tab.evaluate(() => scrollY) > 100 && await seen("customer"), `scrolled, ${height}`);
    await tab.click('.side-tabs [data-side="customer"]');
    assert.ok(await inView(tab, "#phoneShortcut"), "a tab goes to the top of its side");
    await tab.fill("#customerInput", "Thank you");
    await tab.press("#customerInput", "Enter");
    assert.ok(await seen("staff"), `answered, ${height}`);
    await tab.close();
  }
});

screen("on a laptop, Your turn stays in sight too, however far the phrases go", async () => {
  for (const [width, height] of [[1024, 768], [1280, 800], [1280, 640]]) {
    const tab = await browser.open(OFFICE, width, height);
    await tab.click(more("owner"));
    for (const words of ["The fee is 25 dollars.", "Please pay at Window 2."]) {
      await tab.fill("#ownerInput", words);
      await tab.press("#ownerInput", "Enter");
      assert.ok(await inView(tab, "#customerTitle .your-turn"), `${words} at ${width}x${height}`);
    }
    await tab.close();
  }
});

screen("Spanish and Chinese on the big panel are always marked as not checked, and the English stays big", async () => {
  for (const [width, height] of [[375, 812], [1024, 768]]) {
    const tab = await browser.open(OFFICE, width, height);
    for (const [button, words] of [["#langEs", /Sin revisar\. Not checked\./], ["#langZh", /未经检查。 Not checked\./]]) {
      await tab.click(button);
      await tab.click(more("owner"));
      await tab.fill("#ownerInput", "The fee is $25");
      await tab.press("#ownerInput", "Enter");
      assert.ok(await inView(tab, "#zhMark"), `the fee, ${width}`);
      assert.match(await tab.textContent("#zhMark"), words);
      await phrase(tab, "owner", "Please fill out this form");
      assert.ok(await tab.evaluate(() => parseFloat(getComputedStyle(document.getElementById("message")).fontSize)) >= 36, `big words at ${width}`);
      await tab.fill("#ownerInput", "Ask for Dana at the desk");
      await tab.press("#ownerInput", "Enter");
      await tab.waitForTimeout(100);
      assert.equal(await tab.isVisible("#zhMark"), false, "nothing translated, nothing to mark");
      await tab.click(more("owner"));
      await tab.evaluate(() => scrollTo(0, 0));
    }
    await tab.click("#tryBtn");
    assert.ok(await tab.isVisible("#tryIt .unchecked"), "in the demo");
    await tab.close();
  }
});

screen("a message too long for the panel, made bigger or flipped, keeps its not-checked mark and stays off the buttons", async () => {
  for (const [width, height] of [[375, 812], [375, 667], [1024, 768]]) {
    const tab = await browser.open(OFFICE, width, height);
    await tab.click("#langEs");
    await tab.fill("#ownerInput", "Please come back on the first day after the holiday when the parking office on the second floor opens again for new permits");
    await tab.press("#ownerInput", "Enter");
    for (const id of ["#biggerBtn", "#biggerBtn", "#biggerBtn", "#biggerBtn", "#flipBtn"]) {
      if (await tab.getAttribute(id, "aria-disabled") !== "true") await tab.click(id);   // greyed out once nothing larger fits
      for (const end of [0, 9999]) {
        await tab.locator("#display").evaluate((el, y) => { el.scrollTop = y; }, end);
        assert.ok(await inView(tab, "#zhMark"), `${id} at ${width}x${height}, scrolled ${end}`);
        const [mark, tools] = [await tab.locator("#zhMark").boundingBox(), await tab.locator("#clearBtn").boundingBox()];
        assert.ok(mark.y + mark.height <= tools.y + 8, `clear of the buttons, ${id} at ${width}x${height}`);
      }
    }
    await tab.close();
  }
});

screen("the typing box in use stays on the screen after Enter, with every phrase open", async () => {
  for (const [address, width, height] of [[OFFICE, 1024, 768], ["", 1024, 768], [OFFICE, 1280, 800], [OFFICE, 1280, 640], [OFFICE, 375, 667]]) {
    const tab = await browser.open(address, width, height);
    await tab.click(more("owner"));
    await tab.fill("#ownerInput", "The fee is 25 dollars.");
    await tab.press("#ownerInput", "Enter");
    assert.equal(await tab.evaluate(() => document.activeElement.id), "ownerInput");
    assert.ok(await inView(tab, "#ownerInput"), `${address || "shop"} at ${width}x${height}`);
    await tab.close();
  }
});

screen("keyboard: More phrases goes to the first new phrase, and Tab goes through the rest", async () => {
  for (const [side, width, first, next] of [["owner", 1024, "Please go to Window 2", "The fee is $"], ["owner", 375, "Please go to Window 2", "The fee is $"], ["customer", 375, "Hello", "Yes"]]) {
    const tab = await browser.open(OFFICE, width);
    await pickSide(tab, side === "owner" ? "staff" : side);
    await tab.focus(more(side));
    await tab.keyboard.press("Enter");
    const focused = () => tab.evaluate(() => document.activeElement.textContent);
    assert.equal(await focused(), first);
    assert.ok(await inView(tab, `#${side}Phrases button:focus`), `${side} at ${width}`);
    await tab.keyboard.press("Tab");
    assert.equal(await focused(), next);
    await tab.close();
  }
});

screen("no page says messages only ever go straight between the two devices: PeerJS can pass them along", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of ["../index.html", "../README.md", "../src/ui/places.js"]) {
    assert.doesNotMatch(await readFile(new URL(file, import.meta.url), "utf8"), /(straight|directly) between the two|device to device|only helps/i, file);
  }
  const tab = await browser.open(OFFICE);
  assert.match(await tab.textContent("#phoneCard"), /on some networks it also passes the encrypted messages along/);
  await tab.close();
});

screen("on a phone, all of More phrases is on the screen, on both sides", async () => {
  for (const address of [OFFICE, ""]) for (const [width, height] of [[320, 568], [375, 667], [375, 812]]) {
    const tab = await browser.open(address, width, height);
    for (const side of ["owner", "customer"]) {
      await pickSide(tab, side === "owner" ? "staff" : side);
      const box = await tab.locator(more(side)).boundingBox(), row = await tab.locator(`#${side}Send`).locator("..").boundingBox();
      assert.ok(await inView(tab, more(side)) && box.y + box.height <= row.y, `${address || "shop"} ${side} at ${width}x${height}`);
    }
    await tab.close();
  }
});

screen("Clear removes a displayed note, messages and the unfinished reply on the connected phone", async () => {
  for (const [address, action] of [[OFFICE, "#clearBtn"], ["", "#clearVisit"], [OFFICE, "idle"]]) {
    const { counter, phone, close } = await pair(address);
    try {
      await phone.fill("#pInput", "Visitor reply");
      await phone.click("#pSend");
      await counter.waitForFunction(() => document.getElementById("message").textContent === "Visitor reply");
      await counter.click("#more > summary");
      await counter.fill("#notes", "Fictional note ABC");
      await counter.click("#notesShow");
      await phone.waitForSelector("#pMsgs li.them");
      assert.match(await phone.textContent("#pMsgs"), /Fictional note ABC/);
      assert.match(await phone.textContent("#pMsgs"), /Visitor reply/);
      await phone.locator("#pInput").pressSequentially("Private draft");
      if (action === "idle") await counter.evaluate(() => window.CounterTalk.autoClearNow());
      else await counter.click(action);
      await phone.waitForSelector('#pState[data-state="disconnected"]');
      assert.doesNotMatch(await phone.textContent("#pMsgs"), /Fictional note ABC|Visitor reply/);
      assert.equal(await phone.locator("#pMsgs .me, #pMsgs .them, #pMsgs .second").count(), 0);
      assert.equal(await phone.inputValue("#pInput"), "");
      await phone.press("#pInput", "ControlOrMeta+z");
      await phone.press("#pInput", "ControlOrMeta+Shift+z");
      assert.equal(await phone.inputValue("#pInput"), "");
      assert.equal(await counter.inputValue("#notes"), "");
      assert.doesNotMatch(await counter.textContent("body"), /Fictional note ABC|Visitor reply/);
      assert.match(await counter.textContent("#clearedNote"), /offline.*closed/i);
      await counter.fill("#ownerInput", "Next visit");
      await counter.click("#ownerSend");
      assert.doesNotMatch(await phone.textContent("#pMsgs"), /Next visit/);
      assert.deepEqual(counter.problems.concat(phone.problems), []);
    } finally { await close(); }
  }
});

screen("the phone stops saying Connected once the office ends the chat", async () => {
  const { counter, phone, close } = await pair();
  await phrase(counter, "owner", "Yes");
  await counter.click("#clearBtn");
  await phone.waitForSelector('#pState[data-state="disconnected"]');
  assert.doesNotMatch(await phone.textContent("#pMsgs"), /Connected/);
  await close();
});

screen("every button is at least 44 pixels each way, and no text is under 13 pixels", async () => {
  for (const [address, width] of [[OFFICE, 375], ["", 375], [OFFICE, 1280], ["", 1280], [OFFICE + "#join=bad", 375]]) {
    const tab = await browser.open(address, width);
    if (await tab.isVisible("#more > summary")) await tab.click("#more > summary");
    const small = await tab.evaluate(() => [...document.querySelectorAll("button, summary, .row input")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && (r.width < 43.5 || r.height < 43.5);
    }).map((el) => el.id || el.textContent));
    assert.deepEqual(small, [], `${address || "shop"} at ${width}`);
    const tiny = await tab.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => el.getClientRects().length && [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && parseFloat(getComputedStyle(el).fontSize) < 13).map((el) => el.textContent.slice(0, 30)));
    assert.deepEqual(tiny, []);
    await tab.close();
  }
});

screen("nothing runs off the side of the screen", async () => {
  for (const address of [OFFICE, "", "?layout=captions", OFFICE + "#join=bad", "#join=bad"]) {
    for (const width of [320, 375, 768, 1024, 1280]) {
      const tab = await browser.open(address, width);
      const extra = await tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(extra <= 0, `${address || "shop"} at ${width}: ${extra} pixels too wide`);
      assert.deepEqual(tab.problems, []);
      await tab.close();
    }
  }
});

screen("Clear resets both languages, sign settings, sound and privacy without touching unrelated data", async () => {
  const tab = await browser.open(OFFICE, 375);
  await tab.evaluate(() => {
    const el = id => document.getElementById(id);
    localStorage.setItem("other-app", "untouched");
    el("srZh").click();
    el("langEs").click();
    el("wholeSignSwitch").click();
    document.querySelector('[data-signmode="word"]').click();
    el("autoClearToggle").click();
    el("speakToggle").click();
    el("camStatus").textContent = el("teachWord").value = "previous sample";
    document.querySelector("[data-layer=face]").click();
    el("alphaBtn").click();
    for (const id of ["rHands", "rSpace", "rArms", "rBrows", "rMouth", "rGaze", "rHead", "rFps"]) el(id).textContent = "previous sample";
  });
  assert.equal(await tab.evaluate(() => window.heard.lang), "zh-CN");
  await tab.click("#more > summary");
  await tab.click("#clearVisit");
  assert.deepEqual(await tab.evaluate(() => {
    const el = id => document.getElementById(id);
    return [window.heard.lang, el("srEn").getAttribute("aria-pressed"), el("langEn").getAttribute("aria-pressed"),
      el("wholeSignSwitch").checked, el("autoClearToggle").checked, el("speakToggle").checked,
      el("camStatus").textContent, el("teachWord").value, Object.keys(localStorage).filter(k => /^counter/i.test(k)), localStorage.getItem("other-app")];
  }), ["en-US", "true", "true", true, true, false, "", "", [], "untouched"]);
  assert.equal(await tab.locator("body").textContent().then(text => text.includes("previous sample")), false);
  assert.equal(await tab.getAttribute("[data-layer=face]", "aria-pressed"), "true");
  assert.equal(await tab.evaluate(() => document.getElementById("alphabet").hidden), true);
  await tab.evaluate(() => {
    document.getElementById("rHands").textContent = "previous sample";
    window.CounterTalk.autoClearNow();
  });
  assert.equal(await tab.textContent("#rHands"), "–");
  await tab.evaluate(() => {
    localStorage.removeItem("other-app");
    document.getElementById("srZh").click();
    window.CounterTalk.autoClearNow();
  });
  assert.equal(await tab.evaluate(() => window.heard.lang), "en-US");
  await tab.close();
});

screen("Clear and idle hide old signs. Forget needs a separate confirmation", async () => {
  const tab = await browser.open("");
  const key = "counterTalkSigns.v1";
  const old = JSON.stringify([{ w: "Sample shop sign", v: Array(63).fill(0.1) }]);
  const saved = () => tab.evaluate(k => localStorage.getItem(k), key);
  await tab.evaluate(([k, v]) => localStorage.setItem(k, v), [key, old]);
  await tab.reload();
  await tab.waitForFunction(() => !!window.CounterTalk?.freshStart);
  for (const idle of [false, true]) {
    await tab.click("#more > summary");
    assert.doesNotMatch(await tab.textContent("body"), /Sample shop sign/);
    await tab.click("#useSavedSigns");
    assert.match(await tab.textContent("#taughtList"), /Sample shop sign/);
    await tab.click("#forgetSavedSigns");
    assert.equal(await saved(), old);
    assert.equal(await tab.evaluate(() => document.activeElement.id), "keepSavedSigns");
    await tab.click("#keepSavedSigns");
    assert.equal(await saved(), old);
    if (idle) await tab.evaluate(() => window.CounterTalk.autoClearNow());
    else await tab.click("#clearVisit");
    assert.doesNotMatch(await tab.textContent("body"), /Sample shop sign/);
    assert.equal(await saved(), old);
  }
  await tab.click("#more > summary");
  await tab.click("#useSavedSigns");
  await tab.click("#forgetSavedSigns");
  assert.equal(await saved(), old);
  await tab.click("#confirmForget");
  assert.equal(await saved(), null);
  assert.equal(await tab.isVisible("#savedSigns"), false);
  assert.doesNotMatch(await tab.textContent("body"), /Sample shop sign/);
  assert.deepEqual(tab.problems, []);
  await tab.close();
});

screen("an idle visit with only a layout change returns to the shop default", async () => {
  const tab = await browser.open("");
  await tab.click("#signToggle");
  assert.equal(await tab.isVisible("#camBox"), false);
  await tab.evaluate(() => window.CounterTalk.autoClearNow());
  assert.equal(await tab.isVisible("#camBox"), true);
  assert.equal(await tab.evaluate(() => localStorage.getItem("countersign.layout")), null);
  await tab.close();
});

screen("Replacing or stopping a phone clears the departing page and repeated Clear keeps the warning", async () => {
  for (const replace of [true, false]) {
    const { counter, phone, close } = await pair();
    const url = await counter.textContent("#joinLink");
    await phone.fill("#pInput", "Pink reply");
    await phone.click("#pSend");
    await counter.waitForFunction(() => document.getElementById("message").textContent === "Pink reply");
    await counter.click("#more > summary");
    await counter.fill("#notes", "Amber soap");
    await counter.click("#notesShow");
    await phone.waitForSelector("#pMsgs li.them");
    await phone.locator("#pInput").pressSequentially("Half typed blue");
    let second;
    if (replace) {
      second = await browser.open(url, 375);
      await second.waitForSelector('#pState[data-state="connected"]');
    } else await counter.click("#phoneBtn");
    await phone.waitForSelector('#pState[data-state="disconnected"]');
    await phone.press("#pInput", "ControlOrMeta+z");
    await phone.press("#pInput", "ControlOrMeta+Shift+z");
    assert.equal(await phone.inputValue("#pInput"), "");
    assert.doesNotMatch(await phone.textContent("#pMsgs"), /Amber soap|Pink reply/);
    await counter.click("#clearBtn");
    await counter.click("#more > summary");
    await counter.click("#clearVisit");
    assert.match(await counter.textContent("#clearedNote"), /offline.*closed/i);
    if (second) {
      await second.waitForSelector('#pState[data-state="disconnected"]');
      assert.doesNotMatch(await second.textContent("#pMsgs"), /Amber soap|Pink reply/);
      await second.close();
    }
    assert.deepEqual(counter.problems.concat(phone.problems), []);
    await close();
  }
});

screen("A returning phone stays blank until the same counter answers a new check", async () => {
  const { counter, phone, close } = await pair();
  await counter.click("#more > summary");
  await counter.fill("#notes", "Amber soap");
  await counter.click("#notesShow");
  await phone.waitForSelector("#pMsgs li.them");
  await phone.fill("#pInput", "Half typed blue");
  await phone.evaluate(() => window.dispatchEvent(new Event("offline")));
  assert.equal(await phone.inputValue("#pInput"), "");
  assert.doesNotMatch(await phone.innerText("#pMsgs"), /Amber soap/);
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone.waitForSelector('#pState[data-state="connected"]');
  await phone.fill("#pInput", "Fresh reply");
  await phone.click("#pSend");
  await counter.waitForFunction(() => document.getElementById("message").textContent === "Fresh reply");
  await counter.evaluate(() => { BroadcastChannel.prototype.postMessage = () => {}; });
  await counter.click("#clearBtn");
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone.waitForTimeout(200);
  assert.notEqual(await phone.getAttribute("#pState", "data-state"), "connected");
  assert.doesNotMatch(await phone.innerText("#pMsgs"), /Amber soap|Fresh reply/);
  await phone.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  assert.notEqual(await phone.getAttribute("#pState", "data-state"), "connected");
  assert.equal(await phone.inputValue("#pInput"), "");
  assert.deepEqual(counter.problems.concat(phone.problems), []);
  await close();
});
