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
