// Captions first (Dec 11, 2026; the only layout since Dec 24). The hearing person does the work: staff
// captions, staff typing and the phone link come first, the customer picks how they want to talk, and
// sign reading is a labeled experiment behind a button. Why: Deaf critics of sign-language tech say it
// usually puts the work on the Deaf person (docs/NEXT-BUILD-PICK-2026-12-11.md has the sources).
// ?layout=classic opens with sign reading showing, ?layout=captions with it closed.
// The wording of the pick card is a draft until a Deaf adviser has seen it.

export const LAYOUT_KEY = "countersign.layout";
export const BIG_CAPTION_REM = 5;
const LAYOUTS = ["classic", "captions"];

// Big captions that still keep a 13-letter word ("Unfortunately") on one line, so no word breaks in
// the middle. captionWidthPx: the caption box's width. Measured Dec 11 in Chrome: that word is 6.2 times
// the font size wide; 6.4 leaves a little room. 5rem on a tablet; about 2.3rem in a 238px phone box.
const WORD_EM = 6.4, REM_PX = 16;
export function bigCaptionRem(captionWidthPx) {
  if (!Number.isFinite(captionWidthPx) || captionWidthPx <= 0) return BIG_CAPTION_REM;
  return Math.max(2, Math.min(BIG_CAPTION_REM, captionWidthPx / (WORD_EM * REM_PX)));
}

// After a resize or a turn of the tablet: fit the big caption to the new width, but only while staff
// haven't picked their own size with + or -.
export function refitCaption(talk, state, captionWidthPx) {
  if (!talk?.getSize || !talk?.setSize || state.oldSize == null || state.bigSet == null) return;
  if (talk.getSize() !== state.bigSet) return;
  const next = Math.max(state.oldSize, bigCaptionRem(captionWidthPx));
  if (next !== state.bigSet) { talk.setSize(next); state.bigSet = next; }
}

// Is sign reading open at the start? A link (?layout=...) wins, then the saved choice, then open.
export function readLayout({ search = "", stored = null } = {}) {
  let fromLink = null;
  try { fromLink = new URLSearchParams(typeof search === "string" ? search : "").get("layout"); } catch { /* bad link */ }
  if (LAYOUTS.includes(fromLink)) return fromLink;
  if (LAYOUTS.includes(stored)) return stored;
  return "classic";
}

export const nextLayout = (layout) => (layout === "captions" ? "classic" : "captions");

// What the customer can pick. Nothing here assumes they lip-read or want to sign.
export const PREFERENCES = [
  { key: "phone", label: "Type on my phone" },
  { key: "type", label: "Type here" },
  { key: "write", label: "Write on paper" },
  { key: "captions", label: "Talk, I'll read captions" }
];
const MESSAGES = {
  phone: "I'd like to type on my phone.",
  type: "I'd like to type here.",
  write: "Can we write on paper, please?",
  captions: "Please talk. I'll read the captions."
};
export const preferenceMessage = (key) => (Object.hasOwn(MESSAGES, key) ? MESSAGES[key] : null);

// Starts with big captions. A size bigger than that, if the screen already has one, stays.
// state.bigSet remembers the size this picked, so refitCaption knows when staff chose their own.
export function bigCaptions(state, { talk = null, captionWidth = NaN } = {}) {
  if (!talk?.getSize || !talk?.setSize || state.oldSize != null) return;
  state.oldSize = talk.getSize();
  const big = bigCaptionRem(captionWidth);
  state.bigSet = state.oldSize < big ? big : null;
  if (state.bigSet) talk.setSize(big);
}

// Shows or hides sign reading: the camera band, and its settings under More. Hiding it also stops
// the camera, so the camera never runs out of sight.
export function showSigning(doc, visible, { camera = null } = {}) {
  doc.body.classList.toggle("signing-hidden", !visible);
  doc.getElementById("signToggle")?.setAttribute("aria-expanded", visible ? "true" : "false");
  if (!visible && camera?.on) camera.stop();
}
