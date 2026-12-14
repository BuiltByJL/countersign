// Whole-sign suggestions: reads one whole sign (like "hello" or "water") from a short stretch
// of frames and offers its best 3 guesses. It never captions on its own: the page shows the
// guesses as buttons and only a tap adds a word.
//
// What it reuses: the winning entry of Google's 2023 Kaggle "Isolated Sign Language Recognition"
// contest (Hoyeol Sohn, MIT code), as posted on Hugging Face: sign/kaggle-asl-signs-1st-place.
// Credit and hash: models/whole-signs/CREDIT.md. It knows 250 signs.
//
// The file this runs, as read from the file itself (findInputShape below) and from LiteRT.js in
// the browser (getInputDetails / getOutputDetails, Dec 9 2026):
//   input  "inputs"  float32 [frames, 543, 3]   frames = any number (the file says -1)
//   output "outputs" float32 [250]              raw scores, not probabilities (softmax them)
// 543 points per frame, in MediaPipe Holistic order: 468 face, 21 left hand, 33 body (pose),
// 21 right hand. x, y, z each. A part that was not seen is NaN. Confirmed in the winner's MIT
// notebook (github.com/hoyso48/Google---Isolated-Sign-Language-Recognition-1st-place-solution):
// ROWS_PER_FRAME = 543, LHAND = 468..488, RHAND = 522..542, POSE indexes 500.. = 489 + 11..
// The notebook's own preprocessing (built into the file) uses only x and y of 118 points
// (lips, both hands, nose, eyes), centers on lip point 17, keeps the first 384 frames,
// and turns NaN into 0 after scaling. Its last layer is plain scores (from_logits=True).
//
// This file has two halves:
//   1. Pure parts, tested in Node (tests/whole-signs.test.mjs): frame layout, left/right,
//      missing parts, the sign window, scores, labels, and the file's input shape.
//   2. The browser part (createWholeSignReader): loads LiteRT.js and the file, runs it.

export const FACE_POINTS = 468;
export const HAND_POINTS = 21;
export const POSE_POINTS = 33;
export const POINTS_PER_FRAME = FACE_POINTS + HAND_POINTS + POSE_POINTS + HAND_POINTS;   // 543
export const LAYOUT = Object.freeze({ face: 0, leftHand: 468, pose: 489, rightHand: 522 });
export const MAX_FRAMES = 384;           // the notebook keeps only the first 384 frames
const FRAME_SIZE = POINTS_PER_FRAME * 3;

// The lowest top probability that still shows suggestions. NOT tuned: there is no test set of
// real signers yet (docs/research/2026-12-09-whole-sign-reader-plan.md, section 4 says it must be
// chosen on validation data only). 0.5 means "the reader puts more on this word than on all 249
// others together". Change it only after a real test.
export const SUGGEST_THRESHOLD = 0.5;
export const SUGGEST_FLOOR = 0.05;       // second and third guesses below this are not shown

// ---------- 1. pure parts ----------

// Left and right.
//
// The model wants the signer's own left hand in the "left hand" slot, the way MediaPipe Holistic
// filled it in the contest data. Holistic picks its hands from the body: the left hand is the one
// at the body tracker's left wrist. This page runs separate hand, body and face trackers, so:
//
//   1. With a body in view, each hand goes to the body wrist it is nearest to (body points 15 =
//      left wrist, 16 = right wrist, the signer's own sides). This copies what Holistic did, and
//      it keeps the hand slots consistent with the x values of the same picture.
//   2. Without a body, the hand tracker's label decides. Its docs say: "Left and Right handedness
//      correspond to the subject's hands, not the viewer. Passing a horizontally mirrored image
//      will invert these outputs." (developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)
//
// The mirror trap: the page shows the front camera mirrored, like a mirror, but that is only a CSS
// flip of what is drawn (#camBox .mirror). The trackers get the video element's frames, which are
// NOT mirrored. So on the camera the signer's left hand appears on the right of the picture (bigger
// x), the body tracker calls that wrist "left", and the hand tracker labels that hand "Left".
// Everything is judged on the same un-mirrored picture, so no swap is needed anywhere.
//
// If a picture ever were mirrored (a video recorded by a mirroring camera app), both trackers would
// call the signer's left hand "right" and its x would be flipped too. That is the same as the
// left-right flip the winner trained with (flip_lr swaps the hands and flips x), so it stays a
// sign the reader knows. What must never happen is mixing: sides from one picture, x from the other.
export function sideFromLabel(label) {
  if (typeof label !== "string") return null;
  const l = label.toLowerCase();
  return l === "left" || l === "right" ? l : null;
}

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const okPoint = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);

// hands: [{ points: 21 points, label: "Left" | "Right" | null }]. pose: 33 points or null.
// Returns { left, right, method }: the points for each side (or null), and "body" or "label".
export function assignHandSides(hands, pose) {
  const list = (hands || []).filter((h) => h && Array.isArray(h.points) && okPoint(h.points[0]));
  const out = { left: null, right: null, method: "label" };
  if (!list.length) return out;
  const lw = pose && pose[15], rw = pose && pose[16];
  if (okPoint(lw) && okPoint(rw)) {
    out.method = "body";
    const w = (h) => h.points[0];
    if (list.length === 1) {
      const h = list[0];
      if (dist2(w(h), lw) <= dist2(w(h), rw)) out.left = h.points; else out.right = h.points;
      return out;
    }
    const [a, b] = list;
    const straight = dist2(w(a), lw) + dist2(w(b), rw);
    const crossed = dist2(w(b), lw) + dist2(w(a), rw);
    if (straight <= crossed) { out.left = a.points; out.right = b.points; }
    else { out.left = b.points; out.right = a.points; }
    return out;
  }
  for (const h of list) {
    const side = sideFromLabel(h.label);
    if (side && !out[side]) out[side] = h.points;
  }
  return out;
}

// The wrists of the hands in view, left first. Used to tell moving from still.
export function wristsOf(sides) {
  return [sides && sides.left, sides && sides.right].filter(Boolean).map((h) => h[0]);
}

// Both readers learned from upright phone video, 3 wide by 4 tall, where x runs 0 to 1 across the narrow
// side. A webcam picture is wide, so the same person comes out squashed sideways (to 42% at 16:9). This is
// the number x must be stretched by, around the middle, to give the readers the shape they know. Added
// Dec 14; measured on real webcam clips in eval/DEVIATIONS.md.
export const TRAINED_SHAPE = 3 / 4;
export const stretchFor = (width, height) => (width > 0 && height > 0 ? width / height / TRAINED_SHAPE : 1);

// One frame as 543 x 3 numbers. face may have 478 points (the face tracker adds 10 iris points
// at the end); only the first 468 are used. That the first 468 match the old Holistic face mesh
// is the documented layout of the 478-point mesh, but it was not checked point by point here.
export function frameArray({ face = null, leftHand = null, rightHand = null, pose = null, stretch = 1 } = {}) {
  const a = new Float32Array(FRAME_SIZE).fill(NaN);
  const put = (points, offset, count) => {
    if (!Array.isArray(points) || points.length < count) return;
    for (let i = 0; i < count; i++) {
      const p = points[i];
      if (!okPoint(p)) continue;
      const k = (offset + i) * 3;
      a[k] = stretch === 1 ? p.x : 0.5 + (p.x - 0.5) * stretch; a[k + 1] = p.y; a[k + 2] = Number.isFinite(p.z) ? p.z : NaN;
    }
  };
  put(face, LAYOUT.face, FACE_POINTS);
  put(leftHand, LAYOUT.leftHand, HAND_POINTS);
  put(pose, LAYOUT.pose, POSE_POINTS);
  put(rightHand, LAYOUT.rightHand, HAND_POINTS);
  return a;
}

// Frames into one block for the runtime: { data, shape: [T, 543, 3] }. Keeps the first 384.
export function stackFrames(frames, max = MAX_FRAMES) {
  if (!frames || !frames.length) throw new Error("No frames to read.");
  const use = frames.slice(0, max);
  const data = new Float32Array(use.length * FRAME_SIZE);
  use.forEach((f, i) => data.set(f, i * FRAME_SIZE));
  return { data, shape: [use.length, POINTS_PER_FRAME, 3] };
}

// Raw scores to probabilities. The file gives raw scores; if a list already adds up to 1 with
// nothing negative, it is left as it is.
export function toProbabilities(scores) {
  const s = Array.from(scores);
  const sum = s.reduce((a, b) => a + b, 0);
  if (s.every((v) => v >= 0 && v <= 1) && Math.abs(sum - 1) < 1e-3) return s;
  const top = Math.max(...s);
  const e = s.map((v) => Math.exp(v - top));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / total);
}

export function topSigns(probs, labels, k = 3) {
  return Array.from(probs, (p, index) => ({ index, p, label: labels[index] }))
    .sort((a, b) => b.p - a.p)
    .slice(0, k);
}

// The contest list writes some words joined up. Shown as plain words.
const WORDS = {
  thankyou: "thank you", callonphone: "call on phone", frenchfries: "french fries",
  glasswindow: "glass window", haveto: "have to", hesheit: "he/she/it", icecream: "ice cream",
  minemy: "mine/my", weus: "we/us"
};
export function displayWord(label) {
  return WORDS[label] || String(label);
}

// Scores in, up to k suggestions out, or [] when the best one is not sure enough.
// Close call (added Dec 11): when the top word is under the line but the reader is split between two
// words (together they reach the line, and the second has at least half the first's share), both are
// shown, marked close (the list gets closeCall = true). "At least half" is a pick, not tuned; the rule
// was written in eval/DEVIATIONS.md before it was measured.
export const CLOSE_CALL_RATIO = 0.5;
export function pickSuggestions(scores, labels, { threshold = SUGGEST_THRESHOLD, floor = SUGGEST_FLOOR, k = 3 } = {}) {
  const top = topSigns(toProbabilities(scores), labels, k);
  if (!top.length) return [];
  if (top[0].p >= threshold) return top.filter((t, i) => i === 0 || t.p >= floor).map((t) => ({ ...t, word: displayWord(t.label) }));
  const [a, b] = top;
  // written as "not (passes)" so a broken score (NaN) is rejected too
  if (!b || !(a.p + b.p >= threshold) || !(b.p >= CLOSE_CALL_RATIO * a.p)) return [];
  const pair = [a, b].map((t) => ({ ...t, word: displayWord(t.label), close: true }));
  pair.closeCall = true;
  return pair;
}

// The contest's label file: { "word": index }. Returns the words in index order.
export function labelsFromMap(map) {
  if (!map || typeof map !== "object") throw new Error("The sign word list is missing.");
  const entries = Object.entries(map);
  const labels = new Array(entries.length);
  for (const [word, index] of entries) {
    if (!Number.isInteger(index) || index < 0 || index >= entries.length || labels[index] !== undefined) {
      throw new Error("The sign word list has a bad index for " + word + ".");
    }
    labels[index] = word;
  }
  return labels;
}

// ---------- the file's declared input shape ----------
// LiteRT.js 2.6.0 compares a tensor's shape to the declared input shape with plain equality
// (shapesEqual in its dist/index.js), so a declared [-1, 543, 3] ("any number of frames") can
// never be matched. The fix used here: before compiling, write the real frame count into a COPY
// of the file's bytes, in the two places the input shape is stored (shape and shape_signature
// of the input tensor). The file on disk is never changed. The layer that reads frames was written
// for any count, so this only tells the runtime the count in advance.
//
// A .tflite file is a FlatBuffer (schema: tensorflow/lite/schema/schema.fbs). The fields used:
//   Model.subgraphs (field 2) -> SubGraph.tensors (0), SubGraph.inputs (1)
//   Tensor.shape (0), Tensor.name (3), Tensor.shape_signature (7)
function reader(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (p) => dv.getUint32(p, true), i32 = (p) => dv.getInt32(p, true), u16 = (p) => dv.getUint16(p, true);
  const field = (table, id) => {
    const vt = table - i32(table);
    const off = 4 + 2 * id;
    if (off >= u16(vt)) return 0;
    const o = u16(vt + off);
    return o ? table + o : 0;
  };
  const deref = (p) => p + u32(p);
  const vec = (p) => { const v = deref(p); return { len: u32(v), start: v + 4 }; };
  const ints = (v) => Array.from({ length: v.len }, (_, k) => i32(v.start + 4 * k));
  return { dv, u32, i32, field, deref, vec, ints };
}

export function findInputShape(bytes) {
  const r = reader(bytes);
  const root = r.deref(0);
  const subgraphs = r.field(root, 2);
  if (!subgraphs) throw new Error("This file has no subgraphs.");
  const sg = r.deref(r.vec(subgraphs).start);
  const tensors = r.vec(r.field(sg, 0));
  const inputs = r.vec(r.field(sg, 1));
  if (inputs.len !== 1) throw new Error("Expected one input, found " + inputs.len + ".");
  const index = r.i32(inputs.start);
  const t = r.deref(tensors.start + 4 * index);
  const nameField = r.field(t, 3);
  let name = "";
  if (nameField) {
    const s = r.deref(nameField);
    name = new TextDecoder().decode(bytes.subarray(s + 4, s + 4 + r.u32(s)));
  }
  const shapeV = r.vec(r.field(t, 0));
  const sigField = r.field(t, 7);
  const sigV = sigField ? r.vec(sigField) : null;
  return { name, index, shape: r.ints(shapeV), shapeAt: shapeV.start,
    signature: sigV ? r.ints(sigV) : null, signatureAt: sigV ? sigV.start : null };
}

export function withFrameCount(bytes, frames) {
  if (!Number.isInteger(frames) || frames < 1) throw new Error("The frame count must be a whole number above 0.");
  const copy = bytes.slice();
  const info = findInputShape(copy);
  if (info.shape.length !== 3 || info.shape[1] !== POINTS_PER_FRAME || info.shape[2] !== 3) {
    throw new Error("Unexpected input shape: " + info.shape.join("x") + ".");
  }
  const dv = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  dv.setInt32(info.shapeAt, frames, true);
  if (info.signatureAt !== null) dv.setInt32(info.signatureAt, frames, true);
  return copy;
}

// ---------- when a sign starts and ends ----------
// Rule (simple on purpose; times are not tuned on real signers):
//   start  a hand comes into view (after nothing, or after the last sign ended).
//          After a pause or a cut, a hand that is still up starts a new sign only once it
//          moves again (wrist faster than moveSpeed), so a held hand does not repeat.
//   end    "hands-down": no hand for goneMs (0.4 s). Shorter gaps (a missed frame or two) are
//                         bridged. Frames after the last hand are dropped.
//          "pause":      the hands moved (faster than moveSpeed) and then held still (slower
//                         than stillSpeed) for stillMs (0.6 s).
//          "too-long":   maxMs (4 s) since the start. Only kept if the hands moved.
//   keep   only windows at least minMs (0.3 s) long with at least minFrames (8) hand frames.
// Speeds are in picture widths per second, measured on the wrists.
// Limits: signs that run together with no drop or pause become one window; a sign that
// starts with the hands already up and still is only caught once they move; fingerspelling
// with moving hands can make windows too (the threshold usually hides those guesses).
export function createSignSegmenter({ goneMs = 400, stillMs = 600, maxMs = 4000, minMs = 300, minFrames = 8,
    moveSpeed = 0.5, stillSpeed = 0.15 } = {}) {
  let state = "idle";            // "idle" | "active" | "waiting" (hand up after a pause, waiting for movement)
  let frames = [], handTimes = [], start = 0, lastHand = 0, lastHandIndex = -1, moved = false, stillSince = null;
  let prev = null;               // { t, wrists } of the last frame with a hand

  function speedOf(t, wrists) {
    if (!prev || prev.wrists.length !== wrists.length || t <= prev.t) return null;
    let best = 0;
    wrists.forEach((w, i) => { best = Math.max(best, Math.sqrt(dist2(w, prev.wrists[i]))); });
    return best / ((t - prev.t) / 1000);
  }
  function begin(t, data) {
    state = "active";
    frames = [data]; handTimes = [t];
    start = t; lastHand = t; lastHandIndex = 0; moved = false; stillSince = null;
  }
  function close(reason, next) {
    const kept = frames.slice(0, lastHandIndex + 1);
    const handFrames = handTimes.length;
    const window = { frames: kept, start, end: lastHand, reason };
    frames = []; handTimes = [];
    state = next;
    const longEnough = lastHand - start >= minMs && handFrames >= minFrames;
    if (!longEnough) return null;
    if (reason === "too-long" && !moved) return null;
    return window;
  }

  return {
    get state() { return state; },
    reset() { state = "idle"; frames = []; handTimes = []; prev = null; },

    // frame: { t (ms), wrists: [{ x, y }] for the hands in view (empty if none), data: Float32Array }
    // Returns a finished window { frames, start, end, reason } or null.
    push({ t, wrists = [], data }) {
      const hand = wrists.length > 0;
      const speed = hand ? speedOf(t, wrists) : null;
      if (hand) prev = { t, wrists };
      else if (prev && t - prev.t >= goneMs) prev = null;

      if (state === "idle") {
        if (hand) begin(t, data);
        return null;
      }
      if (state === "waiting") {
        if (!hand) { if (t - lastHand >= goneMs) state = "idle"; return null; }
        lastHand = t;
        if (speed !== null && speed >= moveSpeed) begin(t, data);
        return null;
      }

      // active
      if (t - start > maxMs) {
        const out = close("too-long", "waiting");
        if (hand) { lastHand = t; if (speed !== null && speed >= moveSpeed) begin(t, data); }
        return out;
      }
      frames.push(data);
      if (!hand) {
        if (t - lastHand >= goneMs) return close("hands-down", "idle");
        return null;
      }
      lastHand = t; lastHandIndex = frames.length - 1; handTimes.push(t);
      if (speed !== null && speed >= moveSpeed) { moved = true; stillSince = null; }
      else if (speed !== null && speed < stillSpeed) {
        if (stillSince === null) stillSince = t;
        if (moved && t - stillSince >= stillMs) return close("pause", "waiting");
      } else stillSince = null;
      return null;
    }
  };
}

// ---------- 2. the browser part ----------
// LiteRT.js (Google, Apache 2.0), loaded from jsDelivr only when the switch is turned on.
// Pinned to 2.6.0. "/+esm" is jsDelivr's ready-to-import build of the same package (the plain
// dist/index.js imports "@litertjs/wasm-utils" by bare name, which a browser cannot resolve).
export const LITERT_VERSION = "2.6.0";
export const LITERT_MODULE_URL = "https://cdn.jsdelivr.net/npm/@litertjs/core@" + LITERT_VERSION + "/+esm";
export const LITERT_WASM_URL = "https://cdn.jsdelivr.net/npm/@litertjs/core@" + LITERT_VERSION + "/wasm/";
export const MODEL_URL = "models/whole-signs/model.tflite";
export const LABELS_URL = "models/whole-signs/sign_to_prediction_index_map.json";

// The processor (WebAssembly) is used, not the graphics chip. Tried on Dec 9 2026 in Chrome
// with WebGPU available, with and without JSPI: LiteRT.js refused this file on WebGPU with
// "Failed to modify graph with delegate". The error is about the file's steps, not the device.
const ACCELERATOR = "wasm";

let liteRtPromise = null;      // LiteRT.js may only be set up once per page
function loadRuntime(importModule) {
  if (!liteRtPromise) {
    liteRtPromise = (async () => {
      const lite = await importModule(LITERT_MODULE_URL);
      await lite.loadLiteRt(LITERT_WASM_URL);
      return lite;
    })().catch((e) => { liteRtPromise = null; throw e; });
  }
  return liteRtPromise;
}

export function createWholeSignReader({ modelUrl = MODEL_URL, labelsUrl = LABELS_URL,
    importModule = (url) => import(url), fetchImpl } = {}) {
  const get = (url) => (fetchImpl || fetch)(url);
  let lite = null, bytes = null, labels = null, compiled = null, compiledFor = 0, loading = null;
  let details = null;

  async function compileFor(frames) {
    if (compiled && compiledFor === frames) return 0;
    if (compiled) { compiled.delete(); compiled = null; compiledFor = 0; }
    const t0 = performance.now();
    compiled = await lite.loadAndCompile(withFrameCount(bytes, frames), { accelerator: ACCELERATOR });
    compiledFor = frames;
    return performance.now() - t0;
  }
  const plain = (list) => list.map((d) => ({ name: d.name, dtype: d.dtype, shape: Array.from(d.shape) }));

  return {
    get labels() { return labels; },
    get details() { return details; },
    get backend() { return ACCELERATOR; },

    load() {
      if (!loading) {
        loading = (async () => {
          const labelRes = await get(labelsUrl);
          if (!labelRes.ok) throw new Error("The sign word list could not be loaded.");
          labels = labelsFromMap(await labelRes.json());
          if (labels.length !== 250) throw new Error("The sign word list should have 250 words.");
          const fileRes = await get(modelUrl);
          if (!fileRes.ok) throw new Error("The whole-sign file could not be loaded.");
          bytes = new Uint8Array(await fileRes.arrayBuffer());
          const declared = findInputShape(bytes);
          if (declared.shape[1] !== POINTS_PER_FRAME || declared.shape[2] !== 3) throw new Error("The whole-sign file has an unexpected shape.");
          lite = await loadRuntime(importModule);
          await compileFor(1);
          const outputs = compiled.getOutputDetails();
          details = { declaredInput: declared.signature || declared.shape, input: plain(compiled.getInputDetails()),
            output: plain(outputs), accelerator: ACCELERATOR };
          if (outputs.length !== 1 || outputs[0].shape[outputs[0].shape.length - 1] !== labels.length) {
            throw new Error("The whole-sign file does not give one score per word.");
          }
        })().catch((e) => { loading = null; throw e; });
      }
      return loading;
    },

    // frames: list of frameArray() results. Returns { scores: Float32Array(250), frames, compileMs, runMs }.
    async run(frames) {
      await this.load();
      const block = stackFrames(frames);
      const compileMs = await compileFor(block.shape[0]);
      const input = new lite.Tensor(block.data, block.shape);
      const t0 = performance.now();
      let results;
      try { results = await compiled.run(input); }
      finally { input.delete(); }
      const runMs = performance.now() - t0;
      try {
        const out = results[0];
        const ready = out.accelerator === "wasm" ? out : await out.moveTo("wasm");
        const scores = Float32Array.from(ready.toTypedArray());
        if (ready !== out) ready.delete();
        return { scores, frames: block.shape[0], compileMs, runMs };
      } finally { results.forEach((r) => r.delete()); }
    }
  };
}
