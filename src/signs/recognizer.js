// The sign reader interface. Every reader takes one tracked frame and returns one guess,
// so the page does not care which reader is in use and a reader can be swapped.
//
// Frame: { hand, worldHand, handedness, face, pose, aspect, t, image? }
//   hand        21 image points {x, y, z} or null
//   worldHand   21 real-size points or null
//   handedness  "Left" | "Right" | null
//   aspect      videoHeight / videoWidth
//   image       () => JPEG data URL of the frame (only the remote reader uses it)
// Guess: { label, kind, confidence, source }
//   kind  "letter" | "shape" | "sign" | "taught" | null

import { featuresFor } from "./hand-shape.js";
import { classifyBuiltIn } from "./rules.js";
import { classifyKnn } from "./knn.js";

const NOTHING = (source) => ({ label: null, kind: null, confidence: null, source });
const kindOf = (label) => (/^[A-Z]$/.test(label) ? "letter" : "shape");

// The points the shape math should use: real-size points when the tracker gives them,
// otherwise image points with the frame's shape taken into account.
export function shapePoints(frame) {
  if (!frame?.hand) return null;
  return frame.worldHand || frame.hand.map((p) => ({ ...p, y: p.y * (frame.aspect || 1) }));
}

// 1. Hand-written rules. No data, no download. 16 letters and 2 held shapes.
function rulesRecognizer() {
  return {
    name: "rules",
    async ready() {},
    reset() {},
    read(frame) {
      const label = classifyBuiltIn(shapePoints(frame));
      return label ? { label, kind: kindOf(label), confidence: null, source: "rules" } : NOTHING("rules");
    }
  };
}

// 2. Fitted reader: compares the hand to labeled hand shapes taken from real photos.
// The model file is JSON: { labels, recipe, limit, k, minVotes, samples: [{ w, v }], ... }.
// recipe says how the 21 points were turned into numbers (see featuresFor in hand-shape.js).
function knnRecognizer({ samples = null, url = "models/letters-knn.json", limit, k, minVotes, fetchImpl } = {}) {
  let model = samples ? { samples } : null;
  return {
    name: "knn",
    async ready() {
      if (model) return;
      const response = await (fetchImpl || fetch)(url);
      if (!response.ok) throw new Error("The file for the \"Trained on photos\" reader could not be loaded.");
      model = await response.json();
    },
    reset() {},
    read(frame) {
      if (!model || !frame?.hand) return NOTHING("knn");
      const points = frame.worldHand || shapePoints(frame);
      // The saved photo shapes are letters only. The two held signs that are not letters
      // ("I love you", "Open hand") still come from the built-in rules.
      const held = classifyBuiltIn(shapePoints(frame));
      if (held && !/^[A-Z]$/.test(held)) return { label: held, kind: "shape", confidence: null, source: "rules" };
      const hit = classifyKnn(featuresFor(model.recipe, points, frame.handedness), model.samples, {
        limit: limit ?? model.limit ?? 0.45, k: k ?? model.k ?? 5, minVotes: minVotes ?? model.minVotes ?? 3
      });
      if (!hit) return NOTHING("knn");
      const cap = limit ?? model.limit ?? 0.45;
      return { label: hit.label, kind: kindOf(hit.label),
        confidence: Math.max(0, Math.min(1, 1 - hit.distance / cap)), source: "knn" };
    }
  };
}

// 3. Remote reader: sends a frame to the back end, which asks a vision model on another
// machine. Slow next to the others, so it answers at most once per `everyMs` and the last
// answer is reused in between. Off unless the back end has a model set up.
function remoteRecognizer({ endpoint = "/api/recognize", fetchImpl, everyMs = 700, hint = "letter" } = {}) {
  let last = NOTHING("remote"), busy = false, lastSent = -Infinity, error = null;
  const call = (...args) => (fetchImpl || fetch)(...args);
  return {
    name: "remote",
    get error() { return error; },
    async ready() {
      const health = endpoint.replace(/recognize$/, "health");
      let info;
      try { info = await (await call(health)).json(); }
      catch (e) { throw new Error("No server is running, so the remote reader is not available."); }
      if (!info?.model?.configured) throw new Error("The server this page came from has no remote reader set up.");
    },
    reset() { last = NOTHING("remote"); lastSent = -Infinity; },
    read(frame) {
      if (!frame?.hand) { last = NOTHING("remote"); return last; }
      if (!busy && frame.image && frame.t - lastSent >= everyMs) {
        busy = true;
        lastSent = frame.t;
        Promise.resolve()
          .then(() => call(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: frame.image(), hint }) }))
          .then(async (response) => {
            const body = await response.json();
            if (!response.ok) throw new Error(body.message || "The remote reader failed.");
            error = null;
            last = body.label
              ? { label: body.label, kind: hint === "sign" ? "sign" : kindOf(body.label), confidence: body.confidence ?? null, source: body.source || "remote" }
              : NOTHING("remote");
          })
          .catch((e) => { error = e.message; last = NOTHING("remote"); })
          .finally(() => { busy = false; });
      }
      return last;
    }
  };
}

const MAKERS = { rules: rulesRecognizer, knn: knnRecognizer, remote: remoteRecognizer };
export const RECOGNIZERS = Object.keys(MAKERS);

export function createRecognizer(name, options = {}) {
  const make = MAKERS[name];
  if (!make) throw new Error("Unknown sign reader: " + name + ". Choose one of: " + RECOGNIZERS.join(", "));
  return make(options);
}
