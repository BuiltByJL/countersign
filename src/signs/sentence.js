// Sentence mode: collects signed words into one sentence, so the page can show it building
// and then read the whole sentence aloud once, instead of one word at a time.
// Pure logic: no camera, no page, no timers. Time comes from now(), so tests use a fake clock.
//
// Input:
//   sign(emitted)          a word or letter from the caption builder: { label, joinLetter, replaces? }
//   frame({ hand, forming, moving })  once per camera frame: is a hand in view, is a new shape
//                          forming, is a moving letter (J, Z) maybe under way (the pipeline's out.moving)
//   tick()                 a plain time check, for when no frames arrive
//   finish()               the Done button
//   undo()                 the Undo word button
//   dropLetters(since)     letters added since then were part of a word sign: take them back
//   clear()                drop the sentence without reading it
//   configure({ pauseMs, graceMs, maxMs })  change the timing later (bad values are ignored)
// Every call returns a list of events:
//   { type: "update", text, words }               the sentence so far (raw, as signed)
//   { type: "done", text, raw, words, reason }    the finished sentence; reason is
//                                                 "pause", "done", "max" or the reason given to finish()
//
// How a sentence ends:
//   - pause: no new sign for pauseMs (2 s). A hand out of view counts as no new sign.
//     If a new shape is forming when the pause runs out (a fingerspelled letter on its way),
//     it gets up to graceMs (1.5 s) more to land, so the word is finished, not cut off.
//     A short break in "forming" (a dropped tracking frame, a reader that names nothing for a
//     frame) does not end the grace: a frame without it counts only once forming was last seen
//     more than 150 ms ago.
//   - done: the Done button.
//   - max: maxMs (30 s) after the first sign of the sentence.
// An empty sentence never ends with "done": there is nothing to read.
//
// Repeats: the caption builder already stops a held shape from repeating, and motion and
// taught signs have their own rest times. This file does not drop repeated words on top of
// that, so a sign the customer really made twice stays twice.

// Time: the clock may jump far ahead (a hidden browser tab) or, with Date.now(), even go back.
// Far ahead: the sentence ends once, as a pause. Back: the pause and the limit count from the
// new time, so a sentence is never stuck waiting for the old time to come round again.

const LETTER = /^[A-Z]$/;
const DEFAULTS = { pauseMs: 2000, graceMs: 1500, maxMs: 30000 };
const FLICKER_MS = 150;
// A usable time setting: a finite number of milliseconds, 0 or more. Anything else keeps `fallback`.
const ms = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;

export function createSentenceBuilder({ pauseMs, maxMs, graceMs, now = () => Date.now() } = {}) {
  const opts = { pauseMs: ms(pauseMs, DEFAULTS.pauseMs), graceMs: ms(graceMs, DEFAULTS.graceMs), maxMs: ms(maxMs, DEFAULTS.maxMs) };
  // words: [{ text, spelled }]. spelled = built from fingerspelled letters.
  let words = [];
  let open = false;        // the last word is a fingerspelled word that a joined letter may extend
  let lastJoined = false;  // the last letter was added onto an existing word (used by replaces)
  let started = 0, lastSign = 0, forming = false;
  let formingAt = -Infinity;   // the last frame that showed a letter forming

  const plain = () => words.map((w) => w.text);
  const update = () => ({ type: "update", text: plain().join(" "), words: plain() });

  function reset() {
    words = [];
    open = lastJoined = forming = false;
    formingAt = -Infinity;
  }

  function end(reason) {
    if (!words.length) { reset(); return []; }
    const list = plain();
    reset();
    return [{ type: "done", text: tidySentence(list), raw: list.join(" "), words: list, reason }];
  }

  // Ends the sentence if its time is up. Runs before every input.
  function check(t) {
    if (!words.length) return [];
    if (t < lastSign) { lastSign = t; forming = false; formingAt = -Infinity; }   // the clock went back
    if (t < started) started = t;
    const quiet = t - lastSign;
    // The pause is checked first: after a long jump (hidden tab) both are due, and it was a pause.
    if (quiet >= opts.pauseMs && !(forming && quiet < opts.pauseMs + opts.graceMs)) return end("pause");
    if (t - started >= opts.maxMs) return end("max");
    return [];
  }

  function add(label, join, t) {
    const isLetter = LETTER.test(label);
    if (isLetter && join && open && words.length) {
      words[words.length - 1].text += label;
      words[words.length - 1].times.push(t);
      lastJoined = true;
    } else {
      words.push({ text: label, spelled: isLetter, times: [t] });
      lastJoined = false;
    }
    open = isLetter;
  }

  // replaces: the caption builder took back what it names (a string, like "I"), or true if it
  // did not say. Only take something back if it is really still there: after Undo word, the
  // letter may already be gone, and the word before it must stay.
  function canReplace(replaces) {
    if (!words.length) return false;
    const w = words[words.length - 1];
    if (typeof replaces === "string") return w.spelled ? open && w.text.endsWith(replaces) : w.text === replaces;
    return w.spelled ? open : true;
  }

  // Takes back the last letter of an open fingerspelled word, or else the last word.
  // Returns whether the removed letter had been joined onto a word (so the new one joins too).
  function removeLast(replaces) {
    const w = words[words.length - 1];
    const cut = typeof replaces === "string" && replaces && w.text.endsWith(replaces) ? replaces.length : 1;
    if (w.spelled && open && lastJoined && w.text.length > cut) {
      w.text = w.text.slice(0, -cut);
      w.times.splice(-cut, cut);
      return true;
    }
    words.pop();
    return false;
  }

  return {
    get active() { return words.length > 0; },
    get options() { return { ...opts }; },
    configure(next = {}) {
      for (const key of Object.keys(DEFAULTS)) opts[key] = ms(next[key], opts[key]);
      return { ...opts };
    },
    get words() { return plain(); },
    text() { return plain().join(" "); },

    sign(emitted) {
      const label = emitted && typeof emitted.label === "string" ? emitted.label.trim() : "";
      if (!label) return [];
      const t = now();
      const events = check(t);
      if (!words.length) started = t;
      // Join only if the caption builder joined it too (a late J after a double starts a new word there).
      if (emitted.replaces && canReplace(emitted.replaces)) add(label, removeLast(emitted.replaces) && emitted.joinLetter !== false, t);
      else add(label, !!emitted.joinLetter, t);
      lastSign = t;
      forming = false;
      formingAt = -Infinity;
      events.push(update());
      return events;
    },

    frame(info = {}) {
      const t = now();
      if (info.hand && (info.forming || info.moving)) { forming = true; formingAt = t; }
      else if (t - formingAt > FLICKER_MS) forming = false;   // a shorter break is a flicker: keep it
      return check(t);
    },

    tick() { return check(now()); },

    finish(reason = "done") {
      const events = check(now());
      return events.length ? events : end(reason);
    },

    undo() {
      const events = check(now());
      if (events.length || !words.length) return events;
      words.pop();
      open = lastJoined = false;   // a letter that follows must not stick to the word before
      return [update()];
    },

    dropLetters(since) {
      let gone = 0;
      while (words.length && words[words.length - 1].spelled) {
        const w = words[words.length - 1], n = w.times.filter((t) => t >= since).length;
        if (!n) break;
        gone += n;
        w.text = w.text.slice(0, -n);
        w.times.splice(-n, n);
        if (w.text) break;
        words.pop();
      }
      if (!gone) return [];
      open = lastJoined = false;
      return [update()];
    },

    clear() {
      if (!words.length) return [];
      reset();
      return [update()];
    }
  };
}

// Light, honest tidy-up only: a capital first letter, "i" as "I", and a period at the end.
// It never adds, drops or reorders words. ASL word order is different from English, and this
// app does not translate ASL grammar into English: the words stay in the order they were signed.
export function tidySentence(words) {
  const list = (words || []).filter((w) => w !== null && w !== undefined)
    .map((w) => String(w).trim()).filter(Boolean)
    .map((w) => w.replace(/^i(?=$|['’])/, "I"));
  if (!list.length) return "";
  let text = list.join(" ");
  text = text.charAt(0).toUpperCase() + text.slice(1);
  if (!/[.!?]$/.test(text)) text += ".";
  return text;
}
