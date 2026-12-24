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

screen("live captions: the newest spoken word is always on the panel, and the next message starts at its top", async () => {
  const words = "so for the parking permit you need to bring your car registration and one bill that shows your street address and then you fill out the green form and take it to window two".split(" ");
  for (const [address, width, height, flip] of [[OFFICE, 320, 568], [OFFICE, 375, 667], ["", 375, 667, true], [OFFICE, 667, 375], [OFFICE, 1024, 768]]) {
    const tab = await browser.open(address, width, height), at = `${address || "shop"} at ${width}x${height}${flip ? ", flipped" : ""}`;
    await tab.click("#langEs");
    await says(tab, "customer", "How much is the fee?");
    if (flip) await tab.click("#flipBtn");
    await pickSide(tab, "staff");
    await tab.click("#listenBtn");
    await tab.evaluate(() => window.heard.onstart());
    const heard = (text, isFinal) => tab.evaluate(([t, f]) => window.heard.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: f })] }), [text, isFinal]);
    for (const n of [1, 5, 12, 16, 20, 26, words.length]) {
      await heard(words.slice(0, n).join(" "), false);
      const seen = await tab.evaluate(() => {
        const text = document.getElementById("interim").firstChild, last = document.createRange();
        last.setStart(text, text.length - 2);
        last.setEnd(text, text.length);
        const r = last.getBoundingClientRect(), panel = document.getElementById("display"), box = panel.getBoundingClientRect(), css = getComputedStyle(panel);
        const [low, high] = [parseFloat(css.borderBottomWidth), parseFloat(css.borderTopWidth)], turned = panel.classList.contains("flipped");
        return r.top >= box.top + (turned ? low : high) - 2 && r.bottom <= box.bottom - (turned ? high : low) + 2;
      });
      assert.ok(seen, `word ${n}, ${at}`);
    }
    await heard(LONG.repeat(5), true);
    assert.equal(await tab.evaluate(() => Math.round(document.getElementById("display").scrollTop)), 0, `the finished words, ${at}`);
    await tab.close();
  }
});

screen("on the resident's phone every translated message keeps its own not-checked mark, whatever language staff pick next", async () => {
  const counter = await browser.open(OFFICE);
  await counter.click("#phoneShortcut");
  await counter.waitForSelector("#qr svg");
  const phone = await browser.open(await counter.textContent("#joinLink"), 375);
  await phone.waitForSelector('#pState[data-state="connected"]');
  const marks = () => phone.locator("#pMsgs li:has(.second)").evaluateAll((all) => all.map((li) => [li.querySelector(".second").lang, li.querySelector(".second-mark")?.textContent || "no mark"]));
  await counter.click("#langEs");
  await says(counter, "owner", "The fee is $25");
  await says(counter, "owner", "Please fill out this form");
  await phone.waitForFunction(() => document.querySelectorAll("#pMsgs .second").length === 2);
  const es = "Sin revisar. Not checked.", zh = "未经检查。 Not checked.";
  assert.deepEqual(await marks(), [["es", es], ["es", es]]);
  assert.ok(await inView(phone, "#pMsgs li:last-child .second-mark"));
  await counter.click("#langZh");
  await phone.waitForSelector("#pMsgs .second[lang=zh-Hans]");
  assert.deepEqual(await marks(), [["es", es], ["zh-Hans", zh]], "Chinese picked");
  await counter.click("#langEn");
  await phone.waitForFunction(() => !document.querySelector("#pPhrases .second"));
  assert.deepEqual(await marks(), [["es", es], ["zh-Hans", zh]], "English picked");
  await phone.close();
  await counter.close();
});

screen("the demo on a small screen: the button stays whole, and a translation never shows without its mark", async () => {
  for (const [width, height] of [[320, 568], [375, 667], [667, 375]]) for (const lang of ["#langEs", "#langZh"]) {
    const tab = await browser.open(OFFICE, width, height);
    await tab.click(lang);
    await tab.click("#tryBtn");
    for (let step = 1; step <= 4; step++) {
      const [button, words, mark] = await tab.evaluate(() => {
        const dialog = document.getElementById("tryIt"), box = dialog.getBoundingClientRect();
        return [".try-act button", ".try-other", ".try-mark"].map((s) => {
          const el = dialog.querySelector(s), r = el?.getBoundingClientRect();
          return !!r?.height && r.top >= box.top - 1 && r.bottom <= Math.min(box.bottom, innerHeight) + 1;
        });
      });
      const at = `step ${step}, ${lang} at ${width}x${height}`;
      assert.ok(button, `the button, ${at}`);
      if (step > 1 && height > 500) assert.ok(words && mark, `the translation and its mark, ${at}`);
      assert.ok(mark || !words, `a translation without its mark, ${at}`);
      await tab.locator("#tryIt .try-act button").click();
      await tab.waitForTimeout(100);
    }
    await tab.close();
  }
});

screen("a captions problem is never printed over the words of the opening panel", async () => {
  for (const [address, width, height] of [[OFFICE, 320, 568], [OFFICE, 375, 667], ["", 375, 667], [OFFICE, 900, 500], ["", 844, 390], [OFFICE, 900, 600], [OFFICE, 1024, 500], [OFFICE, 1280, 800]]) {
    const tab = await browser.open(address, width, height);
    const mixed = () => tab.evaluate(() => {
      const lines = (el) => { const words = document.createRange(); words.selectNodeContents(el); return [...words.getClientRects()]; };
      const problem = lines(document.getElementById("capStopped"));
      return [...document.querySelectorAll("#sides > div:first-child > *")].some((el) => lines(el).some((a) => problem.some((b) =>
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3)));
    });
    const at = `${address || "shop"} at ${width}x${height}`;
    await tab.click("#listenBtn");
    await tab.evaluate(() => { window.heard.onerror({ error: "not-allowed" }); window.heard.onend(); });
    assert.equal(await mixed(), false, `refused, ${at}`);
    await tab.evaluate(() => scrollTo(0, 0));
    assert.ok(await inView(tab, "#capStopped"), `but the panel does say so, ${at}`);
    assert.match(await tab.textContent("#speechStatus"), /blocked/, "the reason is still said by the button");
    await tab.addInitScript(() => { for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) Object.defineProperty(window, name, { value: undefined, configurable: true }); });
    await tab.reload();
    assert.match(await tab.textContent("#listenBtn"), /not available/);
    assert.equal(await mixed(), false, `no speech recognition, ${at}`);
    await tab.close();
  }
});

screen("Bigger never makes the words smaller, and is greyed out when nothing larger fits", async () => {
  for (const [address, width, height, lang, words] of [[OFFICE, 768, 1024, "#langEs", "Please fill out this form"], [OFFICE, 1024, 768, "#langEs", "Please fill out this form"],
    [OFFICE, 375, 667, "#langEs", "The fee is $25"], [OFFICE, 320, 568, "#langEs", "Please fill out this form"], ["", 375, 667, "#langEn", "Thank you"], [OFFICE, 667, 375, "#langEn", "Thank you"], [OFFICE, 1024, 768, "#langEn", LONG]]) {
    const tab = await browser.open(address, width, height), at = `"${words.slice(0, 20)}" at ${width}x${height}`;
    await tab.click(lang);
    await says(tab, "owner", words);
    const greyed = async () => await tab.getAttribute("#biggerBtn", "aria-disabled") === "true";
    const size = () => tab.evaluate(() => parseFloat(getComputedStyle(document.getElementById("message")).fontSize));
    const start = await size();
    let last = start, taps = 0;
    while (!(await greyed())) {
      assert.ok(++taps < 14, `it ends, ${at}`);
      await tab.click("#biggerBtn");
      const now = await size();
      assert.ok(now > last, `tap ${taps}: ${last} to ${now}, ${at}`);
      last = now;
    }
    if (lang === "#langEs" && height > 500) assert.ok(await inView(tab, "#zh"), `the Spanish is still in sight, ${at}`);
    if (last > start) {
      await tab.click("#smallerBtn");
      assert.ok(await size() < last, `Smaller works at once, ${at}`);
      assert.equal(await greyed(), false, `and Bigger is back, ${at}`);
    }
    await tab.close();
  }
});

// A note counts as seen only if its words are: nothing drawn over them, not even the panel's pointer.
screen("translated buttons are never on the screen without the note that nobody has checked them", async () => {
  for (const [address, width, height, lang] of [[OFFICE, 320, 568, "#langEs"], [OFFICE, 375, 667, "#langZh"], ["", 375, 667, "#langEs"], [OFFICE, 768, 1024, "#langEs"], [OFFICE, 1024, 768, "#langEs"], [OFFICE, 667, 375, "#langEs"], [OFFICE, 900, 500, "#langZh"]]) {
    for (const speaker of ["customer", "owner"]) {
      const tab = await browser.open(address, width, height);
      await tab.click(lang);
      await says(tab, speaker, "Thank you");
      await pickSide(tab, "customer");
      await tab.click(".unfold[aria-controls=customerPhrases]");
      const alone = await tab.evaluate(() => {
        const on = (el, x, y) => { const top = document.elementFromPoint(x, y); return !!top && (el === top || el.contains(top)); };
        const shown = (el) => { const r = el.getBoundingClientRect(), y = r.top + r.height / 2; return r.height > 0 && y > 0 && y < innerHeight && on(el, r.left + r.width / 2, y); };
        const readable = (el) => { const words = document.createRange(); words.selectNodeContents(el); const lines = [...words.getClientRects()]; return lines.length > 0 && lines.every((r) => r.bottom <= innerHeight && [2, r.width / 2, r.width - 2].every((x) => on(el, r.left + x, r.top + r.height / 2))); };
        const bad = [];
        for (let y = 0; y <= document.documentElement.scrollHeight - innerHeight; y += 30) {
          scrollTo(0, y);
          for (const [words, note] of [["#customerPhrases .second", ".customer > .unchecked"], ["#prefChoices .second", ".pref .unchecked"]]) {
            if ([...document.querySelectorAll(words)].some(shown) && !readable(document.querySelector(note))) bad.push(`${words} at ${y}`);
          }
        }
        return bad;
      });
      assert.deepEqual(alone, [], `${address || "shop"} at ${width}x${height}, ${speaker} spoke`);
      await tab.close();
    }
  }
});

screen("keyboard only, with Spanish picked: the note never covers what has the focus, nor the line above it", async () => {
  for (const [width, height] of [[375, 667], [1024, 768], [568, 320]]) {
    const tab = await browser.open(OFFICE, width, height);
    await tab.click("#langEs");
    const cut = await tab.evaluate(() => {
      const note = document.querySelector(".pref .unchecked"), line = document.createRange();
      note.scrollIntoView({ block: "center" });
      line.selectNodeContents(document.getElementById("prefTitle"));
      return Math.round(line.getBoundingClientRect().bottom - note.getBoundingClientRect().top);
    });
    assert.ok(cut <= 0, `${cut}px of the line above the note is covered, ${width}x${height}`);
    await pickSide(tab, "customer");
    await tab.click(".unfold[aria-controls=customerPhrases]");
    await tab.evaluate(() => { document.activeElement.blur(); scrollTo(0, document.body.scrollHeight); });
    await tab.focus("#phoneBtn");
    const hidden = [];
    for (let i = 0; i < 24; i++) {
      await tab.keyboard.press("Shift+Tab");
      const lost = await tab.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2;
        return [r.top + 3, r.bottom - 3].every((y) => { const at = document.elementFromPoint(x, y); return at && (el.contains(at) || at.contains(el)); }) || r.height > innerHeight / 2 ? null : el.id || el.textContent.slice(0, 30);
      });
      if (lost) hidden.push(lost);
    }
    assert.deepEqual(hidden, [], `${width}x${height}`);
    await tab.close();
  }
});

screen("a message that fits leaves the panel nothing to scroll, so it is not one more stop for the Tab key", async () => {
  for (const [place, width, height] of [["", 375, 667], [OFFICE, 667, 375], [OFFICE, 1024, 600]]) {
    const tab = await browser.open(place, width, height);
    for (const pick of ["#langEs", "#langZh"]) {
      await tab.click(pick);
      await says(tab, "owner", "Thank you");
      await tab.waitForFunction(() => document.getElementById("zh").textContent.length > 1);
      assert.equal(await tab.evaluate(() => { const d = document.getElementById("display"); return d.scrollHeight - d.clientHeight; }), 0, `${pick}, ${place || "shop"} at ${width}x${height}`);
    }
    await tab.close();
  }
});

screen("someone who types Spanish is not told there is no Spanish: the line says it was not translated", async () => {
  const tab = await browser.open(OFFICE, 375);
  await tab.click("#langEs");
  for (const [who, words] of [["customer", "¿Dónde está el baño?"], ["customer", "Gracias"], ["owner", "Ask at the front desk"]]) {
    await says(tab, who, words);
    await tab.waitForFunction(() => /^Esta frase no tiene traducción/.test(document.getElementById("zh").textContent));
    assert.equal(await tab.textContent("#zh"), "Esta frase no tiene traducción · Not translated", words);
  }
  await tab.click("#langZh");
  await tab.waitForFunction(() => /^这句话没有中文翻译/.test(document.getElementById("zh").textContent));
  assert.equal(await tab.textContent("#zh"), "这句话没有中文翻译 · Not translated");
  await tab.close();
});

screen("on a phone the panel's buttons stay out of the words' part of the panel, scrolled or not", async () => {
  for (const [address, width, height] of [[OFFICE, 320, 568], [OFFICE, 375, 667], ["", 375, 667], [OFFICE, 667, 375], [OFFICE, 768, 1024]]) {
    const tab = await browser.open(address, width, height);
    await says(tab, "owner", "Please come back on Monday");
    for (const y of [0, 60, 300]) {
      const over = await tab.evaluate((to) => {
        scrollTo(0, to);
        const panel = document.getElementById("display"), end = panel.getBoundingClientRect().bottom - parseFloat(getComputedStyle(panel).borderBottomWidth);
        return Math.max(...[...document.querySelectorAll(".caption-tools button")].map((b) => end - b.getBoundingClientRect().top));
      }, y);
      assert.ok(over <= 0.5, `${over} pixels, ${address || "shop"} at ${width}x${height}, scrolled ${y}`);
    }
    await tab.close();
  }
});

screen("a refused microphone gets the real reason even when the browser gives none, and only then", async () => {
  for (const [state, line] of [["denied", /^Live captions are blocked\. Check your microphone permissions, or type instead\.$/], ["prompt", /^Captions ended\./], [null, /^Captions ended\./]]) {
    const tab = await browser.open(OFFICE, 375);
    await tab.evaluate((answer) => { Object.defineProperty(navigator, "permissions", { configurable: true, value: answer ? { query: async () => ({ state: answer }) } : undefined }); }, state);
    await tab.click("#listenBtn");
    await tab.evaluate(() => { window.heard.onend(); window.heard.onend(); });   // it tries once more by itself, then gives up
    await tab.waitForTimeout(100);
    assert.match(await tab.textContent("#speechStatus"), line, String(state));
    assert.ok(await inView(tab, "#typeInstead"));
    await tab.close();
  }
});

screen("a sideways phone or a very low window shows the translation too, not only its not-checked mark", async () => {
  for (const [address, width, height] of [[OFFICE, 900, 500], [OFFICE, 844, 390], ["", 844, 390], [OFFICE, 667, 375], [OFFICE, 568, 320], [OFFICE, 1280, 480]]) {
    const tab = await browser.open(address, width, height), at = `${address || "shop"} at ${width}x${height}`;
    for (const lang of ["#langEs", "#langZh"]) {
      await tab.click(lang);
      await says(tab, "owner", "Please come back on Monday");
      assert.ok(await inView(tab, "#zhMark"), `${lang}, the mark, ${at}`);
      for (const flip of [false, true]) {
        const whole = await tab.evaluate(() => {
          const box = document.getElementById("display"), b = box.getBoundingClientRect(), edge = getComputedStyle(box), words = document.createRange();
          const [up, down] = [edge.borderTopWidth, edge.borderBottomWidth].map(parseFloat), turned = box.classList.contains("flipped");
          const top = b.top + (turned ? down : up), bottom = b.bottom - (turned ? up : down);
          return ["message", "zh"].every((id) => { words.selectNodeContents(document.getElementById(id)); return [...words.getClientRects()].every((r) => r.top >= top - 4 && r.bottom <= bottom + 4); });
        });
        assert.ok(whole, `${lang}, both lines whole, flipped ${flip}, ${at}`);
        await tab.click("#flipBtn");
      }
    }
    await tab.close();
  }
});

screen("asking for an interpreter always puts the note about what staff do next on the staff's side of the screen, whole", async () => {
  for (const [width, height] of [[1024, 768], [1280, 800], [1024, 600], [375, 667], [844, 390], [667, 375]]) {
    const tab = await browser.open(OFFICE, width, height);
    for (const before of [0, 60, 400]) {
      await says(tab, "owner", "Good morning");
      await pickSide(tab, "customer");
      await tab.evaluate((y) => scrollTo(0, y), before);
      await tab.locator("#customerPhrases button", { hasText: "I need a sign language interpreter" }).first().click();
      await pickSide(tab, "staff");
      const hidden = await tab.evaluate(() => [...document.querySelectorAll("#interpreterStep p")].filter((line) => {
        const words = document.createRange();
        words.selectNodeContents(line);
        return ![...words.getClientRects()].every((r) => [r.top + 2, r.bottom - 2].every((y) => line.contains(document.elementFromPoint(r.left + r.width / 2, y))));
      }).map((line) => line.textContent));
      assert.deepEqual(hidden, [], `${width}x${height}, scrolled ${before} before`);
      await tab.click("#clearBtn");
    }
    await tab.close();
  }
});

screen("the demo on a phone held sideways: what to do next, the button and the translation are all on screen", async () => {
  for (const [width, height] of [[844, 390], [667, 375], [640, 400], [568, 320]]) for (const lang of ["#langEn", "#langEs"]) {
    const tab = await browser.open(OFFICE, width, height);
    await tab.click(lang);
    await tab.click("#tryBtn");
    for (let step = 1; step <= 4; step++) {
      await tab.waitForTimeout(50);
      const lost = await tab.evaluate(() => {
        const dialog = document.getElementById("tryIt"), box = dialog.getBoundingClientRect();
        return ["#tryTitle", ".try-head button", ".try-label", "#tryAsk", ".try-act button", ".try-msg", ".try-other", ".try-mark"].filter((s) => {
          const el = dialog.querySelector(s), r = el.getBoundingClientRect();
          if (!r.height) return false;   // no translation in English
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.top < box.top - 1 || r.bottom > box.bottom + 1 || !(el.contains(at) || at?.contains(el));
        });
      });
      const allowed = height < 375 ? ["#tryTitle", ".try-head button", ".try-label", ".try-msg", ".try-other", ".try-mark"] : [];   // the smallest window scrolls
      assert.deepEqual(lost.filter((s) => !allowed.includes(s)), [], `step ${step}, ${lang} at ${width}x${height}`);
      await tab.locator("#tryIt .try-act button").click();
      if (step === 4) await tab.waitForSelector(".try-end:not([hidden])", { timeout: 6000 });
    }
    assert.match(await tab.textContent(".try-limits"), /prototype.*does not replace an interpreter/i);
    await tab.close();
  }
});

screen("asking for an interpreter in the page's own Spanish or Chinese words brings staff the same note", async () => {
  const tab = await browser.open(OFFICE, 1024, 768);
  for (const words of ["I need a sign language interpreter", "Necesito un intérprete de lengua de señas", "necesito un interprete", "我需要一位手语翻译"]) {
    await says(tab, "customer", words);
    assert.ok(await tab.isVisible("#interpreterStep"), words);
    await tab.click("#clearBtn");
    assert.equal(await tab.isVisible("#interpreterStep"), false, "gone after Clear");
  }
  for (const words of ["Necesito un formulario", "我需要一张表格"]) {
    await says(tab, "customer", words);
    assert.equal(await tab.isVisible("#interpreterStep"), false, words);
  }
  await tab.close();
});

screen("a refused microphone shows its reason and Type instead on the screen, on a sideways phone too, and never takes the box someone types in off it", async () => {
  for (const [address, width, height] of [["", 844, 390], [OFFICE, 667, 375], [OFFICE, 568, 320], [OFFICE, 375, 667]]) {
    const tab = await browser.open(address, width, height), at = `${address || "shop"} at ${width}x${height}`;
    await tab.click("#listenBtn");
    await tab.evaluate(() => { window.heard.onerror({ error: "not-allowed" }); window.heard.onend(); });
    assert.ok(await inView(tab, "#speechStatus"), `the reason, ${at}`);
    assert.ok(await inView(tab, "#typeInstead"), `Type instead, ${at}`);
    await tab.click("#typeInstead");
    await tab.click("#listenBtn");
    await tab.evaluate(() => window.heard.onstart());
    await tab.fill("#ownerInput", "half a reply");
    await tab.focus("#ownerInput");
    await tab.evaluate(() => { window.heard.onerror({ error: "network" }); window.heard.onend(); });
    assert.ok(await inView(tab, "#ownerInput"), `the box someone types in stays on the screen, ${at}`);
    await tab.close();
  }
});

screen("a message too long for the panel shows an arrow while more of it is below, and only then", async () => {
  for (const [address, width, height] of [[OFFICE, 844, 390], ["", 667, 375], [OFFICE, 375, 667], [OFFICE, 1024, 768]]) for (const flip of [false, true]) {
    const tab = await browser.open(address, width, height), at = `${address || "shop"} at ${width}x${height}${flip ? ", flipped" : ""}`;
    const arrow = () => tab.evaluate(() => getComputedStyle(document.querySelector(".caption-tools"), "::before").content !== "none");
    const scroll = async (y) => { await tab.evaluate((to) => { document.getElementById("display").scrollTop = to; }, y); await tab.waitForTimeout(60); };
    await says(tab, "owner", "The fee is $25");
    if (flip) await tab.click("#flipBtn");
    assert.equal(await arrow(), false, `a short message, ${at}`);
    const shape = () => tab.evaluate(() => { const box = document.getElementById("display"), css = getComputedStyle(box); return [box.offsetWidth, css.borderRadius, css.margin, css.padding].join(" "); });
    const usual = await shape();
    await says(tab, "owner", LONG.repeat(6) + "Come back on Tuesday.");
    assert.equal(await arrow(), true, `at the start, ${at}`);
    assert.equal(await shape(), usual, `the panel keeps its shape, ${at}`);
    await scroll(99999);
    assert.equal(await arrow(), false, `at the end, ${at}`);
    await scroll(0);
    assert.equal(await arrow(), true, `back at the start, ${at}`);
    await tab.click("#clearBtn");
    assert.equal(await arrow(), false, `after Clear, ${at}`);
    await tab.close();
  }
});

screen("the shop shows the Spanish and Chinese the page already has for how someone would like to talk", async () => {
  const tab = await browser.open("", 1024, 768);
  for (const [lang, tag] of [["#langEs", "es"], ["#langZh", "zh-Hans"]]) {
    await tab.click(lang);
    assert.deepEqual(await tab.locator("#prefChoices button").evaluateAll((all) => all.map((b) => b.querySelector(".second")?.lang)), [tag, tag, tag, tag]);
    assert.ok(await tab.isVisible(".pref .unchecked"), "with the note that nobody has checked them");
    await tab.locator("#prefChoices button", { hasText: "Write on paper" }).first().click();
    await tab.waitForFunction((l) => document.getElementById("zh").lang === l && document.getElementById("zh").textContent, tag);
    assert.doesNotMatch(await tab.textContent("#zh"), /Not translated/);
    assert.ok(await inView(tab, "#zhMark"));
  }
  await tab.close();
});
