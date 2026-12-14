// Turns a stream of per-frame guesses into words.
//   - a guess must stay the same for several frames before it counts
//   - letters shown one after another join into one word
//   - holding a shape does not repeat it
//   - a moving letter (J, Z) can take back the still letter its hold left behind
//   - a taught sign shown again within taughtRepeatMs counts only if the hand left (or nothing
//     was read) for stableFrames frames in between; a flicker shorter than that is not a new sign
// Pure logic: no camera, no page.
//
// Emitted events: { label, joinLetter } as before. A moving letter that takes back the letter
// before it also has replaces: "<that letter>", e.g. { label: "J", joinLetter: true, replaces: "I" }.
// words and text() already show the result; replaces tells a listener what was taken back.

const LETTER = /^[A-Z]$/;

export function createCaptionBuilder({ stableFrames = 10, letterJoinMs = 1500, taughtRepeatMs = 2500,
    replaceMs = 1500 } = {}) {
  let words = [];
  let stamps = [];       // next to words: for a spelled word, when each of its letters was added; null for a sign
  let lastKey = null, streak = 0, streakStart = 0, counted = false, held = null;
  let lastTaught = { word: null, t: 0 }, lastLetterSeen = -Infinity;
  let lastEmit = null;   // { label, t, letter, joined, moving }: the newest thing added to words

  function emit(label, joinLetter, t = 0, letter = false, moving = false) {
    const join = joinLetter && words.length > 0;
    if (join) { words[words.length - 1] += label; stamps[stamps.length - 1]?.push(t); }
    else { words.push(label); stamps.push(letter ? [t] : null); }
    lastEmit = { label, t, letter, joined: join, moving };
    return { label, joinLetter: join };
  }
  // Takes the last n letters off the newest word; the word goes when nothing is left.
  function cut(n) {
    const i = words.length - 1;
    words[i] = words[i].slice(0, -n);
    stamps[i]?.splice(-n, n);
    if (!words[i]) { words.pop(); stamps.pop(); }
  }
  function reset() {
    lastKey = held = null;
    streak = 0;
    lastLetterSeen = -Infinity;
    lastEmit = null;
  }

  return {
    get words() { return words.slice(); },
    // The still letter being held right now (already counted), or null.
    get heldLetter() { return held && LETTER.test(held) ? held : null; },
    text() { return words.join(" "); },
    reset,
    clear() { words = []; stamps = []; reset(); },

    // One frame's guess. guess: { label, kind } or null. t: milliseconds.
    // holdMs: 0 = a guess counts after stableFrames frames. Above 0 = it counts after this long and at least
    // half of stableFrames, so a fast camera does not count a passing shape and a slow one is not left behind.
    push(guess, t, { holdMs = 0 } = {}) {
      const label = guess?.label ?? null;
      const taught = label !== null && guess.kind === "taught";
      const key = taught ? "taught:" + label : label;
      if (key === lastKey) streak++;
      else { lastKey = key; streak = 1; streakStart = t; counted = false; }
      const stable = holdMs > 0 ? t - streakStart >= holdMs && streak >= stableFrames / 2 : streak >= stableFrames;
      const out = { live: stable && label ? label : null, emitted: null };
      if (!stable) return out;
      // Nothing read for stableFrames frames (the hand left, or no shape): the next sign is new,
      // even a taught sign that was shown less than taughtRepeatMs ago (signed twice on purpose).
      if (!label) { held = null; lastTaught = { word: null, t: 0 }; return out; }

      const letter = !taught && LETTER.test(label);
      const fresh = taught
        ? lastTaught.word !== label || t - lastTaught.t >= taughtRepeatMs
        : held !== label;
      const first = !counted;
      counted = true;
      if (first && fresh) {
        if (taught) lastTaught = { word: label, t };
        // The pause is measured from the last stable letter to the start of this one.
        const join = letter && streakStart - lastLetterSeen < letterJoinMs;
        // English has no triple letters: a letter that would join a word ending in two of it is
        // not added (a double letter, then a short gap, then the same letter again).
        const triple = join && words.length && words[words.length - 1].endsWith(label + label);
        if (!triple) out.emitted = emit(label, join, t, letter);
        if (!letter) lastLetterSeen = -Infinity;
      }
      held = taught ? null : label;
      if (letter) lastLetterSeen = t;
      return out;
    },

    // Letters added at or after `since` were part of a word sign, not spelling: take them back.
    // Only the newest letters go; a whole sign in the caption stops it. Returns how many went.
    dropLetters(since) {
      let gone = 0;
      while (stamps.length && stamps[stamps.length - 1]) {
        const n = stamps[stamps.length - 1].filter((t) => t >= since).length;
        if (!n) break;
        gone += n;
        const whole = n === stamps[stamps.length - 1].length;
        cut(n);
        if (!whole) break;
      }
      if (gone) { lastLetterSeen = -Infinity; lastEmit = null; }
      return gone;
    },

    // The Undo word button: the next letter starts a new word, whatever the timing.
    breakWord() { lastLetterSeen = -Infinity; lastEmit = null; },

    // A motion sign fired. It always starts a new word. heldLabel is the hand shape still
    // on screen, so it is not read again as a letter when the motion ends.
    motion(label, t, heldLabel = null) {
      lastLetterSeen = -Infinity;
      lastKey = null;
      streak = 0;
      held = heldLabel;
      return emit(label, false, t, false);
    },

    // A double letter landed (see double-letter.js): the held still letter counts once more and
    // joins the word. Only if it is still the held letter, it was the newest thing added, and
    // nothing was added since the hop began (since): a long blur lets push() count it on its own.
    // Never a third copy in a row (LL, not LLL): a hand wandering while it holds a letter adds one at most.
    repeatLetter(label, t, since = -Infinity) {
      const last = lastEmit;
      if (!LETTER.test(label) || held !== label || !last || last.label !== label || !last.letter || last.moving || last.t > since) return null;
      if (words.length && words[words.length - 1].endsWith(label + label)) return null;   // English has no triple letters
      const out = { ...emit(label, true, t, true), double: true };
      lastEmit.prev = last;   // so a J from the same hold can take the whole double back (motionLetter)
      lastLetterSeen = t;
      return out;
    },

    // A moving letter fired (J or Z). It is a letter, so it joins the spelled word like any
    // other letter: it joins when its movement began less than letterJoinMs after the last letter.
    //   onset      when the fingertip started moving (ms)
    //   holdStart  when the hand took up the J or Z start shape (pinky up, or index up) and
    //              held it without a break until now; null if that hold is not known
    //
    // The take-back rule (the I-to-J problem): J starts from the "I" shape and Z from a
    // pointing shape, and a reader names that shape after 10 steady frames (I, D, X or anything
    // else). That still letter is replaced by the moving letter, so I + J gives "J", not "IJ",
    // only when all of these hold:
    //   1. the newest thing added was a still letter (not a whole sign, a taught sign, or another
    //      moving letter: J then J again is "JJ"),
    //   2. it was added during the same unbroken hold (at or after holdStart), and
    //   3. the movement began no more than replaceMs (1.5 s) after it was added.
    // So "HI", then the hand relaxes or changes shape, then J, gives "HIJ": the hold broke.
    // And an I held still for more than 1.5 s before the J also stays: "IJ".
    // A double that landed during this same hold is taken back first: the J's own stroke can look like
    // a double-letter hop (slide, then settle, still reading I), which would otherwise leave "IJ".
    motionLetter(label, t, { onset = t, holdStart = null } = {}) {
      // undone: what this takes back, reported in replaces so the sentence builder removes the same letters.
      let undone = "";
      if (lastEmit?.prev && holdStart !== null && lastEmit.prev.t >= holdStart && words.length > 0) {
        cut(lastEmit.label.length);
        undone = lastEmit.label;
        lastEmit = lastEmit.prev;
      }
      const last = lastEmit;
      const takeBack = last && last.letter && !last.moving && holdStart !== null && last.t >= holdStart &&
        onset - last.t <= replaceMs && words.length > 0;
      let out;
      if (takeBack) {
        const word = words[words.length - 1];
        if (word.endsWith(last.label)) cut(last.label.length);
        else { words.pop(); stamps.pop(); }
        out = { ...emit(label, last.joined, t, true, true), replaces: undone + last.label };
      } else {
        out = emit(label, onset - lastLetterSeen < letterJoinMs, t, true, true);
        if (undone) out.replaces = undone;
      }
      lastLetterSeen = t;
      lastKey = null;
      streak = 0;
      held = null;
      return out;
    }
  };
}
