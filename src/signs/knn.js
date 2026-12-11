// Nearest-neighbor matcher. Used for signs a person teaches the app, and for the reader
// fitted on real photos. "Nearest neighbor" means: find the saved hand shapes closest to
// this one and let them vote.
import { shapeDistance } from "./hand-shape.js";

// samples: [{ w: label, v: number[63] }]
// Returns { label, distance } or null when nothing is close enough or the vote is too weak.
export function classifyKnn(vec, samples, { limit = 0.45, k = 5, minVotes = 3 } = {}) {
  if (!vec || !samples || !samples.length) return null;
  const near = samples.map((s) => ({ w: s.w, d: shapeDistance(vec, s.v) }))
    .sort((x, y) => x.d - y.d).slice(0, k);
  if (near[0].d > limit) return null;
  const votes = new Map();
  for (const n of near) {
    if (n.d > limit) continue;
    const entry = votes.get(n.w) || { count: 0, best: n.d };
    entry.count++;
    votes.set(n.w, entry);
  }
  let winner = null;
  for (const [label, entry] of votes) {
    if (!winner || entry.count > winner.count || (entry.count === winner.count && entry.best < winner.best)) {
      winner = { label, count: entry.count, best: entry.best };
    }
  }
  return winner && winner.count >= Math.min(minVotes, samples.length, k)
    ? { label: winner.label, distance: winner.best } : null;
}
