// The framing hint: one calm line, "Keep your hands in the picture", over the camera view.
// Why: the robustness study (EXPLORATORY, Dec 11) found that a signer partly out of the picture is the one
// camera problem that clearly hurts the reader (first guess 90.1% -> 78.4% with the left quarter cut off).
// It mostly showed nothing rather than a wrong word, so the customer gets no feedback unless we say so.
// Mirror (left-handed), dim light, low resolution, 15 fps and JPEG made no clear difference: no hint for those.
// Pure logic, no page code, so it can be tested: tests/framing-hint.test.mjs.

// 1.5 seconds with no usable hand before the hint shows. Why this number:
// - the letter reader already treats a pause under 1.5 s as part of the same word (README), so a normal
//   pause between letters or signs never brings the hint up;
// - a few dropped tracking frames (a hand moving fast) are well under it, so the hint does not flicker;
// - it is still short enough that a customer standing off to one side learns quickly.
export const FRAMING_HINT_DELAY_MS = 1500;

// The words, in the caption languages (the same three as the caption labels in index.html).
// Spanish and Chinese: written by Claude, not checked by a native speaker. UNVERIFIED.
export const FRAMING_HINT_TEXT = {
  en: "Keep your hands in the picture",
  es: "Mantenga las manos frente a la cámara",     // UNVERIFIED translation (machine check Dec 11)
  zh: "请把手保持在画面内"                           // UNVERIFIED translation (machine check Dec 11: no 双手, one hand is enough)
};

// A hand counts as in the picture when the tracker found it and none of its points lie past an edge.
// MediaPipe gives x and y from 0 to 1 across the picture; points of a hand that is cut off by the
// picture's edge are guessed outside that range. UNVERIFIED on real cut-off hands: checked with made-up ones.
export function handInPicture(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length === 0) return false;
  return landmarks.every((p) => p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
}

// update(hands, now) -> true while the hint should show.
// hands: the tracker's list of hands (each a list of points); now: time in milliseconds.
// Shows once no hand has been fully in the picture for delayMs; hides on the first frame one is back.
export function createFramingHint({ delayMs = FRAMING_HINT_DELAY_MS } = {}) {
  let missingSince = null;
  return {
    update(hands, now) {
      if (Array.isArray(hands) && hands.some(handInPicture)) { missingSince = null; return false; }
      if (missingSince === null) missingSince = now;
      return now - missingSince >= delayMs;
    },
    reset() { missingSince = null; }
  };
}
