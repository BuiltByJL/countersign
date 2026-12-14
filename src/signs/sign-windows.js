// Which stretch of frames to read as one word sign. Pure logic: no camera, no page.
//
// A sign can end in three ways, and each one asks for a read:
//   "hands-down"  no hand for goneMs.
//   "hold"        the hands moved, then slowed to a near stop for holdMs.
//   "tick"        the hands are still going: look anyway every tickMs, so a sign that runs straight
//                 into the next one is not lost. The page asks for more certainty here (word-rule.js).
// "hold" and "tick" do NOT close the window. If the read is not sure, the window keeps growing, so a
// short stop in the middle of a sign does not cut it in two. When a word is accepted the page calls
// cut(end): frames up to there are used up and the next sign starts after them.
// A window never reaches back more than maxMs. When the whole window is not clear, the newest part
// alone may be: "tails" lists shorter windows ending at the same moment, to try next.
// Speeds are in picture widths per second, measured on the wrists.
export const SIGN_WINDOWS = { goneMs: 300, holdMs: 130, tickMs: 300, maxMs: 2600, minMs: 260, minFrames: 5,
  moveSpeed: 0.35, stillSpeed: 0.2, tails: [1500, 900] };

export function createSignWindows(options = {}) {
  const o = { ...SIGN_WINDOWS, ...options };
  let frames = [];            // [{ t, data, hand }] since the last cut
  let lastHand = -Infinity, moved = false, stillSince = null, lastAsk = -Infinity, held = false;
  let prev = null;

  function speedOf(t, wrists) {
    if (!prev || prev.wrists.length !== wrists.length || t <= prev.t) return null;
    return Math.max(...wrists.map((w, i) => Math.hypot(w.x - prev.wrists[i].x, w.y - prev.wrists[i].y))) / ((t - prev.t) / 1000);
  }
  function restart() { frames = []; moved = false; stillSince = null; held = false; lastAsk = -Infinity; }
  function part(fromMs, reason) {
    const end = lastHand, use = frames.filter((f) => f.t <= end && f.t >= end - fromMs);
    const hands = use.filter((f) => f.hand);
    if (hands.length < o.minFrames || end - hands[0].t < o.minMs) return null;
    return { frames: use.map((f) => f.data), start: hands[0].t, end, reason };
  }
  function ask(reason) {
    const whole = part(o.maxMs, reason);
    if (!whole) return null;
    whole.tails = o.tails.filter((ms) => whole.end - whole.start > ms * 1.25).map((ms) => part(ms, reason)).filter(Boolean);
    return whole;
  }

  return {
    get active() { return frames.length > 0; },
    get moving() { return moved && stillSince === null && frames.length > 0; },
    reset() { restart(); prev = null; lastHand = -Infinity; },
    // A word was read from frames up to `end`: the next sign starts after it.
    cut(end) {
      frames = frames.filter((f) => f.t > end);
      moved = false; stillSince = null; held = false;
      if (!frames.some((f) => f.hand)) frames = [];
    },
    // frame: { t (ms), wrists: [{ x, y }] (empty if no hand), data: Float32Array }
    // Returns a window { frames, start, end, reason, tails: [shorter windows] } or null.
    push({ t, wrists = [], data }) {
      const hand = wrists.length > 0;
      if (!hand && !frames.length) return null;
      const speed = hand ? speedOf(t, wrists) : null;
      if (hand) { prev = { t, wrists }; lastHand = t; }
      else if (prev && t - prev.t >= o.goneMs) prev = null;
      frames.push({ t, data, hand });
      while (frames.length && t - frames[0].t > o.maxMs + o.goneMs) frames.shift();

      if (!hand) {
        if (t - lastHand < o.goneMs) return null;
        const out = ask("hands-down");     // the hands left: read what there is and start fresh
        restart();
        return out;
      }
      if (speed !== null && speed >= o.moveSpeed) { moved = true; stillSince = null; held = false; }
      else if (speed !== null && speed < o.stillSpeed) { if (stillSince === null) stillSince = t; }
      else if (speed !== null) stillSince = null;
      if (!moved) return null;             // a hand that only holds still is spelling, not a word sign
      if (stillSince !== null && !held && t - stillSince >= o.holdMs) { held = true; lastAsk = t; return ask("hold"); }
      if (stillSince === null && t - lastAsk >= o.tickMs) {
        const first = lastAsk === -Infinity;
        lastAsk = t;
        return first ? null : ask("tick");
      }
      return null;
    }
  };
}
