// Our own small reader for 39 counter words (help, bathroom, water, thank you ...).
// Trained from scratch on PopSign ASL v2.1 (Georgia Tech, CC BY 4.0). Credit, hash and limits:
// models/counter-signs/CREDIT.md. It runs in this browser tab with ONNX Runtime Web.
//
// Input "frames": float32 [1, 32, 543, 3], the same 543 points per frame as whole-signs.js makes
// (NaN = not seen). Only frames with a hand are used, spread evenly to 32. Output "shares":
// float32 [1, 39], adds up to 1. It was never shown a movement that is NOT one of the 39 words, so it
// always leans toward some word: src/signs/word-rule.js decides when to believe it.

export const COUNTER_WORDS = ("hello bye please thankyou yes no fine bad not same where who why wait water drink food like " +
  "finish sick milk pizza snack hot store now later tomorrow time look give open close have can help bathroom eat more").split(" ");
export const COUNTER_MODEL_URL = "models/counter-signs/model.onnx";
export const ORT_VERSION = "1.22.0";
export const ORT_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + ORT_VERSION + "/dist/";
export const COUNTER_FRAMES = 32;
const POINTS = 543, SIZE = POINTS * 3;
const HAND_STARTS = [468, 522], HAND_POINTS = 21;

// True when at least one hand point was seen in this frame (frame: Float32Array from frameArray).
export function frameHasHand(frame) {
  return HAND_STARTS.some((start) => {
    for (let i = 0; i < HAND_POINTS; i++) if (Number.isFinite(frame[(start + i) * 3])) return true;
    return false;
  });
}

// The 32 frames the reader gets, as one block; null if no frame shows a hand.
export function pickFrames(frames, count = COUNTER_FRAMES) {
  const seen = (frames || []).filter(frameHasHand);
  if (!seen.length) return null;
  const block = new Float32Array(count * SIZE);
  for (let i = 0; i < count; i++) block.set(seen[Math.floor((i + 0.5) * seen.length / count)], i * SIZE);
  return block;
}

export function createCounterSignReader({ modelUrl = COUNTER_MODEL_URL, importModule = (url) => import(url), fetchImpl } = {}) {
  let ort = null, session = null, loading = null;
  return {
    labels: COUNTER_WORDS,
    load() {
      if (!loading) {
        loading = (async () => {
          const res = await (fetchImpl || fetch)(modelUrl);
          if (!res.ok) throw new Error("The counter-word file could not be loaded.");
          const bytes = new Uint8Array(await res.arrayBuffer());
          ort = await importModule(ORT_BASE + "ort.wasm.min.mjs");
          ort.env.wasm.wasmPaths = ORT_BASE;
          ort.env.wasm.numThreads = 1;      // more needs special server headers this page does not have
          session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
        })().catch((e) => { loading = null; throw e; });
      }
      return loading;
    },
    // frames: list of frameArray() results. Returns { shares: Float32Array(39), runMs } or null (no hand).
    async run(frames) {
      await this.load();
      const block = pickFrames(frames);
      if (!block) return null;
      const t0 = performance.now();
      const out = await session.run({ frames: new ort.Tensor("float32", block, [1, COUNTER_FRAMES, POINTS, 3]) });
      return { shares: Float32Array.from(out.shares.data), runMs: performance.now() - t0 };
    }
  };
}
