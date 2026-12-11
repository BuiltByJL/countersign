// Double letters (the LL in HELLO, the SS in GLASS).
// In ASL fingerspelling a doubled letter is shown by a small, quick hop or slide of the same
// hand shape. The caption builder on its own never repeats a held shape (that stops one long
// hold from typing "LLLL"), so without this a double letter came out single.
//
// The rule, in palm lengths (wrist to middle knuckle, as seen in the image), so a near hand and
// a far hand give the same numbers:
//   1. Rest: the hand holds a still letter that the caption builder has already counted, and
//      stays within stillRadius of one spot for settleMs. The rest is counted from settleMs before
//      the first still frame, so minRestMs (250) needs only about 50 ms more of stillness.
//   2. Hop: the hand leaves that spot. While it moves, the reader may name the same letter or
//      nothing (motion blur). Another letter, a lost hand for longer than lostMs, or no new rest
//      within maxHopMs cancels the hop.
//   3. Land: the hand rests again (as in 1) and the reader names the same letter.
//      If the new spot is minHop to maxHop palms from the old one, the letter counts again.
//   4. Straight: the way from the old spot to the new one is one short slide, not a curvy wander.
//      A bounce that comes back to the same spot is NOT counted (no clear way to tell it from
//      shaking with made-up points); only a slide to a new spot is.
// Slow drift is not a hop: drifting slower than about stillRadius per half of settleMs keeps
// the hand "at rest", and the rest spot follows it. A long move is not a hop either (maxHop).
//
// MADE-UP NUMBERS: chosen from made-up hand points only (tests/double-letters.test.mjs), never
// checked with a real signer. Pure logic: no camera, no page.

const LETTER = /^[A-Z]$/;
export const DOUBLE_LETTER = { settleMs: 200, minRestMs: 250, stillRadius: 0.15, minHop: 0.3, maxHop: 2.5, maxHopMs: 600, lostMs: 300, maxBend: 0.35, minBend: 0.2 };

// Hand center and palm length in image units (y scaled by aspect), or null if unusable.
function measure(hand, aspect) {
  if (!Array.isArray(hand) || hand.length < 10) return null;
  const w = hand[0], k = hand[9];
  if (![w?.x, w?.y, k?.x, k?.y].every(Number.isFinite)) return null;
  const palm = Math.hypot(k.x - w.x, (k.y - w.y) * aspect);
  if (!(palm > 0)) return null;
  return { x: (w.x + k.x) / 2, y: (w.y + k.y) * aspect / 2, palm };
}

// Distance from point p to the segment a-b.
function offLine(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy));
}

export function createDoubleLetterDetector(options = {}) {
  const o = { ...DOUBLE_LETTER, ...options };
  let recent = [];    // [{ t, x, y, palm }] within the last settleMs
  let rest = null;    // { label, x, y, t, since }: the last moment the hand rested on a counted letter, resting since `since`
  let hop = null;     // { label, x, y, start, other }: the hand left `rest` and has not landed yet
  let lastSeen = -Infinity;

  function reset() { recent = []; rest = null; hop = null; lastSeen = -Infinity; }

  // At rest: enough history, and every recent center within stillRadius of their mean.
  function stillSpot() {
    if (recent.length < 3 || recent[recent.length - 1].t - recent[0].t < o.settleMs * 0.8) return null;
    const n = recent.length;
    const x = recent.reduce((s, p) => s + p.x, 0) / n, y = recent.reduce((s, p) => s + p.y, 0) / n;
    const palm = recent.reduce((s, p) => s + p.palm, 0) / n;
    const far = Math.max(...recent.map((p) => Math.hypot(p.x - x, p.y - y)));
    return far <= o.stillRadius * palm ? { x, y, palm } : null;
  }

  return {
    reset,
    // One frame. label: this frame's reading (or null); held: the still letter the caption builder
    // is holding (or null); hand: image points; aspect: height / width of the image (how the app passes it: recognizer.js, index.html).
    // Returns null, or { label, since } when a double letter landed (since = when the hop began).
    update({ t, label = null, held = null, hand = null, aspect = 1 } = {}) {
      if (!Number.isFinite(t)) return null;
      const m = measure(hand, Number.isFinite(aspect) && aspect > 0 ? aspect : 1);
      if (!m) {
        if (t - lastSeen > o.lostMs) reset();
        return null;
      }
      if (t - lastSeen > o.lostMs) { recent = []; rest = null; hop = null; }
      lastSeen = t;
      recent = recent.filter((p) => t - p.t <= o.settleMs + 1);   // + 1 ms: at 15 frames a second, 3 x 66.67 ms is a hair over 200
      recent.push({ t, ...m });
      const spot = stillSpot();

      if (hop) {
        hop.path.push({ x: m.x, y: m.y });
        if (label && label !== hop.label) { hop.other = (hop.other || 0) + 1; }
        else hop.other = 0;
        if (hop.other >= 3 || t - hop.start > o.maxHopMs) { hop = null; rest = null; return null; }
        if (!spot || label !== hop.label) return null;
        const d = Math.hypot(spot.x - hop.x, spot.y - hop.y) / spot.palm;
        // One short straight slide, not a curvy wander: no point of the way may stray from the
        // straight line between the two rest spots by more than maxBend of the hop (at least minBend palms).
        const bend = Math.max(...hop.path.map((p) => offLine(p, hop, spot))) / spot.palm;
        const landed = hop;
        hop = null;
        rest = { label, x: spot.x, y: spot.y, t, since: t - o.settleMs };
        return d >= o.minHop && d <= o.maxHop && bend <= Math.max(o.minBend, o.maxBend * d) ? { label: landed.label, since: landed.start } : null;
      }

      if (spot) {
        // A frame where the reader names nothing (blur as the hop starts) keeps the old rest;
        // another letter, or a letter the caption builder is not holding, ends it.
        if (label && LETTER.test(label) && label === held) rest = { label, x: spot.x, y: spot.y, t, since: rest?.label === label ? rest.since : t - o.settleMs };
        else if (label || held !== rest?.label) rest = null;
        return null;
      }
      // Not at rest: the hand left the spot it last rested on (only right after resting there).
      if (rest && t - rest.t <= o.settleMs && rest.t - rest.since >= o.minRestMs) hop = { label: rest.label, x: rest.x, y: rest.y, start: rest.t, other: 0, path: [] };
      rest = null;
      return null;
    }
  };
}
