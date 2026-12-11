// Hand shape features from 21 hand points. Pure math, no browser needed.
// Turn 21 hand points into a shape that ignores where the hand is and how far away it is.
export function features(lm) {
  const w = lm[0], m = lm[9];
  const scale = Math.hypot(m.x - w.x, m.y - w.y, m.z - w.z) || 1;
  const v = [];
  for (const p of lm) v.push((p.x - w.x) / scale, (p.y - w.y) / scale, (p.z - w.z) / scale);
  return v;
}
export function shapeDistance(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i += 3) s += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
  return s / (a.length / 3);
}
// Angles and palm-relative distances work for either hand and any camera mirror.
export function handShape(lm) {
  if (lm?.length !== 21) return null;
  const vector = (a, b) => [lm[b].x - lm[a].x, lm[b].y - lm[a].y, lm[b].z - lm[a].z];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const length = (v) => Math.hypot(...v);
  const cosine = (a, b) => dot(a, b) / (length(a) * length(b));
  const palm = length(vector(0, 9));
  if (!(palm > 0)) return null;
  const distance = (a, b) => length(vector(a, b)) / palm;
  const joint = (a, b, c) => cosine(vector(b, a), vector(b, c));

  const bends = [5, 9, 13, 17].map((base) => {
    const pip = joint(base, base + 1, base + 2);
    const dip = joint(base + 1, base + 2, base + 3);
    const reach = distance(0, base + 3) - distance(0, base + 1);
    const state = pip < -0.82 && dip < -0.80 && reach > 0.18 ? "E" :
      (pip > -0.55 || dip > -0.55) && reach < 0.12 ? "C" : "?";
    return { pip, dip, reach, state };
  });
  return { vector, dot, cosine, length, palm, distance, joint, bends,
    fingers: bends.map((bend) => bend.state).join("") };
}


// Features for the fitted reader. Uses MediaPipe "world" points (real-size, same units on
// every axis) when they exist, and mirrors left hands so both hands look like a right hand.
export function featuresWorld(points, handedness = null) {
  const v = features(points);
  if (handedness === "Left") for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
  return v;
}

// Features that do not change when the hand turns: the 21 points are measured in the palm's
// own frame (up = wrist to middle knuckle, across = pinky knuckle to index knuckle).
// Which way the palm points is added back as two extra direction triples, scaled by
// orientWeight, because a few letters differ only by direction (K and P, G and Q).
// Result: 63 numbers, plus 6 when orientWeight > 0.
export function featuresCanonical(points, handedness = null, orientWeight = 0) {
  const flip = handedness === "Left" ? -1 : 1;
  const P = points.map((p) => [p.x * flip, p.y, p.z]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const up = sub(P[9], P[0]), palm = Math.hypot(...up) || 1, y = unit(up);
  const side = sub(P[5], P[17]), along = dot(side, y);
  const x = unit([side[0] - along * y[0], side[1] - along * y[1], side[2] - along * y[2]]);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  const v = [];
  for (const p of P) { const d = sub(p, P[0]); v.push(dot(d, x) / palm, dot(d, y) / palm, dot(d, z) / palm); }
  if (orientWeight > 0) v.push(...y.map((n) => n * orientWeight), ...z.map((n) => n * orientWeight));
  return v;
}

// Picks the feature recipe a fitted reader file was made with.
export function featuresFor(recipe, points, handedness) {
  if (recipe && recipe.kind === "canonical") return featuresCanonical(points, handedness, recipe.orientWeight || 0);
  return featuresWorld(points, handedness);
}
