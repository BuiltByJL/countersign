// A dropped download can put the old translator beside the new Office page.
// Set BASE to a clean e25d7c4 export to replay its exact script. Otherwise
// reproduce its public interface, which had no clear() method.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium, startBrowser } from "./helpers/browser.mjs";

let browser, oldScript;
before(async () => {
  if (!chromium) return;
  if (process.env.BASE) {
    oldScript = await readFile(join(process.env.BASE, "src/ui/translator.js"));
    assert.equal(createHash("sha256").update(oldScript).digest("hex"),
      "af2ccc1b32c5f58bc8f931f5bf5c44048ce14b2be37f620e1a73af1ed2a5e86d");
  } else {
    oldScript = `window.CounterTranslator = { create() { return {
      translate: async () => "", get() {}, state: () => "", percent: () => 0
    }; } };`;
  }
  browser = await startBrowser();
});
after(async () => { await browser?.stop(); });

for (const [width, height] of [[375, 812], [1280, 900]]) {
  test(`Clear with a cached pre-upgrade translator at ${width}px`, {
    skip: chromium ? false : "Requires Playwright (see tests/helpers/browser.mjs)",
  }, async () => {
    const tab = await browser.open("?place=office", width, height);
    try {
      let intercepted = false;
      await tab.route(url => url.pathname === "/src/ui/translator.js", route => {
        intercepted = true;
        return route.fulfill({ contentType: "text/javascript", body: oldScript });
      });
      await tab.reload();
      assert.ok(intercepted, "the new page requested the old file");
      assert.equal(await tab.evaluate(() => typeof window.CounterTranslator.create({}).clear), "undefined");

      if (await tab.isVisible(".side-tabs")) await tab.click('.side-tabs [data-side="customer"]');
      await tab.fill("#customerInput", "I need an interpreter for room 32");
      await tab.click("#customerSend");
      assert.equal(await tab.textContent("#message"), "I need an interpreter for room 32");
      assert.ok(await tab.locator("#history li").count());
      assert.equal(await tab.locator("#interpreterStep").evaluate(el => el.hidden), false);

      // Leave drafts on both sides, including fields under collapsed controls.
      const drafts = { notes: "Baker Lane", ownerInput: "berth 29", customerInput: "visitor zero", teachWord: "sunset" };
      const readDrafts = () => tab.evaluate(ids => Object.fromEntries(
        ids.map(id => [id, document.getElementById(id).value])), Object.keys(drafts));
      await tab.evaluate(values => {
        for (const [id, text] of Object.entries(values)) {
          const field = document.getElementById(id);
          field.value = text;
          field.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }, drafts);
      assert.deepEqual(await readDrafts(), drafts);
      await tab.click("#clearBtn");
      assert.deepEqual(await readDrafts(), { notes: "", ownerInput: "", customerInput: "", teachWord: "" },
        `Private text after Clear at ${width}px. Page errors: ${tab.problems.join(", ")}`);
      for (const id of ["message", "interim", "earlier", "zh", "srLog", "history"]) {
        assert.equal(await tab.textContent("#" + id), "", id);
      }
      assert.equal(await tab.locator("#interpreterStep").evaluate(el => el.hidden), true);
      assert.ok(await tab.isVisible("#clearedNote"));
      assert.deepEqual(tab.problems, []);
    } finally {
      await tab.close();
    }
  });
}
