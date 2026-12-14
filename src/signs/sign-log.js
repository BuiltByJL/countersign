// Developer check, only with ?signlog=1 in the address: keeps the last 20 seconds of hand and arm points
// and what the readers decided, in this tab's memory, so a sign that was missed can be looked at later.
// No pictures and no face points. Nothing is sent anywhere; a file is made only when "Save log" is tapped.
import { handShape } from "./hand-shape.js";
import { motionFrame } from "./motion.js";
import { shapePoints } from "./recognizer.js";

export const SIGN_LOG_MS = 20000;
export const wantsSignLog = (search) => new URLSearchParams(search || "").get("signlog") === "1";
const round = (points, n) => points ? points.slice(0, n).map((p) => [p.x, p.y, p.z].map((v) => Math.round((v || 0) * 1e4) / 1e4)) : null;

export function createSignLog({ keepMs = SIGN_LOG_MS } = {}) {
  let frames = [], events = [];
  const trim = (list, t) => { while (list.length && t - list[0].t > keepMs) list.shift(); };
  return {
    // frame: the same object the letter pipeline got; out: what it answered.
    frame(frame, out, hands = []) {
      const shape = handShape(shapePoints(frame));
      const m = shape ? motionFrame(frame.hand, shape, null, null, null, frame.aspect || 1, frame.t) : null;
      frames.push({ t: Math.round(frame.t), tracked: frame.handedness, bodySide: frame.bodySide ?? null,
        fingers: shape ? shape.fingers : null, facing: m ? Math.round(m.face2cam * 100) / 100 : null, thumbOut: m ? m.thumbOut : null,
        guess: out?.guess?.label ?? null, live: out?.live ?? null, emitted: out?.emitted ?? null,
        hand: round(frame.hand, 21), world: round(frame.worldHand, 21), arms: round(frame.pose, 25)?.slice(11, 17) ?? null,
        hands: hands.map((h) => ({ label: h.label, wrist: round(h.points, 1)[0] })) });
      trim(frames, frame.t);
    },
    event(kind, data) {
      const t = Math.round(Number.isFinite(data?.t) ? data.t : frames.at(-1)?.t ?? 0);
      events.push({ kind, ...data, t });
      trim(events, t);
    },
    snapshot(extra = {}) { return { what: "Countersign sign log: hand and arm points only, no pictures", ...extra, frames, events }; },
    clear() { frames = []; events = []; }
  };
}
