// "Captions first" layout (added Dec 11, 2026). The hearing person does the work: staff captions, staff
// typing and the phone link come first, the customer picks how they want to talk, and sign reading is a
// labeled experiment behind a button. Why: Deaf critics of sign-language tech say it usually puts the
// work on the Deaf person (docs/NEXT-BUILD-PICK-2026-12-11.md has the sources).
// It is an addition. The old layout stays the default; one tap, or ?layout=classic, switches back.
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

// After a resize or a turn of the tablet: fit the big caption to the new width, but only while this
// layout is on and staff haven't picked their own size with + or -.
export function refitCaption(talk, state, captionWidthPx) {
  if (!talk?.getSize || !talk?.setSize || state.oldSize == null || state.bigSet == null) return;
  if (talk.getSize() !== state.bigSet) return;
  const next = Math.max(state.oldSize, bigCaptionRem(captionWidthPx));
  if (next !== state.bigSet) { talk.setSize(next); state.bigSet = next; }
}

// Which layout to show. A link (?layout=...) wins, then the saved choice, then the old layout.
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

// Puts the page in one layout. doc: the page's document. Safe to call again with the same layout.
// talk: window.CounterTalk (caption size); camera: window.CounterSignCamera (to stop it when hidden).
// captionWidth: the caption box's width in pixels, for the caption size.
export function applyLayout(doc, layout, { talk = null, camera = null, state = {}, captionWidth = NaN } = {}) {
  const on = layout === "captions";
  const body = doc.body, $ = (id) => doc.getElementById(id);
  const phoneCard = $("phoneCard"), customer = doc.querySelector(".card.customer"), staff = doc.querySelector(".card.staff");
  body.classList.toggle("captions-first", on);
  $("layoutBtn")?.setAttribute("aria-pressed", on ? "true" : "false");
  const pref = $("prefCard");
  if (pref) pref.hidden = !on;

  // The phone link moves out of "More" to sit right after the staff card, and back again.
  if (phoneCard && customer && staff) {
    if (on && !state.phoneHome) {
      state.phoneHome = doc.createComment("phone card's place in More");
      phoneCard.parentNode.insertBefore(state.phoneHome, phoneCard);
      customer.parentNode.insertBefore(phoneCard, customer);
    } else if (!on && state.phoneHome) {
      state.phoneHome.parentNode.insertBefore(phoneCard, state.phoneHome);
      state.phoneHome.remove();
      state.phoneHome = null;
    }
  }

  // Sign reading starts hidden in this layout; it comes back as it was in the old layout.
  showSigning(doc, !on, { camera });

  // Bigger captions in this layout. Switching back: a size staff chose with + or - comes back
  // exactly; otherwise the size goes back to following the screen width (resetSize).
  if (talk?.getSize && talk?.setSize) {
    if (on && state.oldSize == null) {
      state.oldSize = talk.getSize();
      state.hadFixedSize = talk.hasFixedSize ? talk.hasFixedSize() : true;
      const big = bigCaptionRem(captionWidth);
      if (state.oldSize < big) { talk.setSize(big); state.bigSet = big; }
      else state.bigSet = null;
    } else if (!on && state.oldSize != null) {
      if (!state.hadFixedSize && talk.resetSize) talk.resetSize();
      else talk.setSize(state.oldSize);
      state.oldSize = null;
      state.bigSet = null;
    }
  }
  return state;
}

// Shows or hides the sign-reading part of the customer card. Hiding it also stops the camera,
// so the camera never runs out of sight.
export function showSigning(doc, visible, { camera = null } = {}) {
  const customer = doc.querySelector(".card.customer");
  if (!customer) return;
  customer.classList.toggle("signing-hidden", !visible);
  doc.body?.classList.toggle("signing-hidden", !visible);   // also hides the sign cards in More
  doc.getElementById("signToggle")?.setAttribute("aria-expanded", visible ? "true" : "false");
  if (!visible && camera?.on) camera.stop();
}
