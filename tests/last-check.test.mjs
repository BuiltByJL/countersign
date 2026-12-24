// What the last check found on Dec 24, 2026, each fault at the sizes it was seen at. Like screen.test.mjs,
// these open the page in a real browser and are skipped where Playwright isn't installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startBrowser, inView } from "./helpers/browser.mjs";

const SKIP = chromium ? false : "Playwright isn't installed (tests/helpers/browser.mjs says how to run these)";
const OFFICE = "?place=office";
let browser;
before(async () => { if (!SKIP) browser = await startBrowser(); });
after(async () => { await browser?.stop(); });
const screen = (name, run) => test(name, { skip: SKIP }, run);

const pickSide = async (tab, side) => { if (await tab.isVisible(".side-tabs")) await tab.click(`.side-tabs button[data-side="${side}"]`); };
const says = async (tab, who, words) => {
  await pickSide(tab, who === "owner" ? "staff" : "customer");
  await tab.fill(`#${who}Input`, words);
  await tab.press(`#${who}Input`, "Enter");
};
const LONG = "Bring your lease and a power bill, two papers that show your street address, your photo card, and the pink copy of the form that came in the mail last month with your name on it. ";

screen("on a short window the Staff and Resident tabs never cover the message", async () => {
  for (const [address, width, height] of [[OFFICE, 900, 500], [OFFICE, 844, 390], [OFFICE, 667, 375], ["", 640, 400], ["", 568, 320]]) {
    const tab = await browser.open(address, width, height);
    await tab.click("#langEs");
    await says(tab, "customer", "Where do I go for a parking permit?");
    await says(tab, "owner", "The fee is $25");
    for (let y = 0; y <= 300; y += 50) {
      const under = await tab.evaluate((to) => {
        scrollTo(0, to);
        return ["message", "zh", "zhMark"].filter((id) => {
          const words = document.createRange();
          words.selectNodeContents(document.getElementById(id));
          return [...words.getClientRects()].some((r) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(".side-tabs"));
        });
      }, y);
      assert.deepEqual(under, [], `${address || "shop"} at ${width}x${height}, scrolled ${y}`);
    }
    await tab.close();
  }
});

screen("a new long message opens at its first line, wherever the last one was scrolled to", async () => {
  for (const [address, width, height] of [[OFFICE, 375, 667], [OFFICE, 1024, 768], ["", 667, 375]]) {
    const tab = await browser.open(address, width, height);
    const scrolled = () => tab.evaluate(() => Math.round(document.getElementById("display").scrollTop));
    await says(tab, "owner", LONG.repeat(6));
    await tab.evaluate(() => { const panel = document.getElementById("display"); panel.scrollTop = panel.scrollHeight; });
    assert.ok(await scrolled() > 0, "long enough to scroll");
    await says(tab, "owner", "The next answer. " + LONG.repeat(5));
    assert.equal(await scrolled(), 0, `${address || "shop"} at ${width}x${height}`);
    await tab.close();
  }
});
