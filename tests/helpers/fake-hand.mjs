// Builds made-up hands for tests. Units: the palm (wrist to middle knuckle) is 1 long.
// Point order matches MediaPipe: 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 pinky.
const BASES = { index: [0.3, 0.95, 0], middle: [0, 1, 0], ring: [-0.25, 0.93, 0], pinky: [-0.5, 0.8, 0] };
const FINGERS = ["index", "middle", "ring", "pinky"];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function finger(base, state, angleDeg = 0) {
  if (state === "curled") {
    const pip = add(base, [0, 0.5, 0.87], 0.45);
    const dip = add(pip, [0, -0.9, 0.44], 0.3);
    return [base, pip, dip, add(dip, [0, -0.7, -0.7], 0.25)];
  }
  const a = angleDeg * Math.PI / 180, dir = [Math.sin(a), Math.cos(a), 0];
  const pip = add(base, dir, 0.45), dip = add(pip, dir, 0.3);
  return [base, pip, dip, add(dip, dir, 0.25)];
}
const THUMBS = {
  out: [[0.3, 0.2, 0], [0.55, 0.45, 0], [0.87, 0.45, 0], [1.15, 0.45, 0]],        // straight out to the side
  folded: [[0.3, 0.2, 0], [0.4, 0.45, 0.1], [0.2, 0.6, 0.15], [0, 0.7, 0.15]],    // across the palm
  up: [[0.3, 0.2, 0], [0.55, 0.45, 0], [0.52, 0.75, 0.05], [0.5, 1.0, 0.1]]       // beside the fist
};

// fingers: "EECC" style string for index, middle, ring, pinky (E extended, C curled).
// fan: degrees for each extended finger (positive leans toward the index side).
export function fakeHand(fingers, thumb, fan = [0, 0, 0, 0]) {
  const points = [[0, 0, 0], ...THUMBS[thumb]];
  FINGERS.forEach((name, i) => points.push(...finger(BASES[name], fingers[i] === "E" ? "extended" : "curled", fan[i])));
  return points.map(([x, y, z]) => ({ x, y, z }));
}

export const SHAPES = {
  "A": () => fakeHand("CCCC", "up"),
  "B": () => fakeHand("EEEE", "folded"),
  "I": () => fakeHand("CCCE", "folded"),
  "L": () => fakeHand("ECCC", "out"),
  "U": () => fakeHand("EECC", "folded"),
  "V": () => fakeHand("EECC", "folded", [12, -12, 0, 0]),
  "W": () => fakeHand("EEEC", "folded", [15, 0, -15, 0]),
  "Y": () => fakeHand("CCCE", "out"),
  "I love you": () => fakeHand("ECCE", "out"),
  "Open hand": () => fakeHand("EEEE", "out", [15, 0, -15, -30])
};

export const mirror = (hand) => hand.map((p) => ({ ...p, x: -p.x }));
export function rotate(hand, degrees) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return hand.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z }));
}
// Shrink and move the hand, as if it were small and off-center in a camera frame.
export const place = (hand, scale = 0.2, dx = 0.5, dy = 0.5) =>
  hand.map((p) => ({ x: p.x * scale + dx, y: p.y * scale + dy, z: p.z * scale }));
// Deterministic "random" numbers so tests give the same result every run.
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ---- moving hands, for the J and Z tests ----
// Two more shapes: "I" with the pinky up is SHAPES.I; pointing ("1", index only) is below.
export const POINTING = () => fakeHand("ECCC", "folded");

// A hand as a camera sees it: fingers up (image y grows downward), `size` wide, with the
// chosen fingertip (8 index, 20 pinky) moved to `tip`. Everything else moves with it.
export function handAt(hand, tip, size = 0.15, tipIndex = 20) {
  const upright = rotate(hand, 180).map((p) => ({ x: p.x * size, y: p.y * size, z: p.z * size }));
  const dx = tip.x - upright[tipIndex].x, dy = tip.y - upright[tipIndex].y;
  return upright.map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z }));
}

// Which way the thumb side points in the image (+1 right, -1 left), read from the knuckles.
export const thumbSideX = (hand) => Math.sign(rotate(hand, 180)[5].x - rotate(hand, 180)[17].x);

// Points along a path made of straight pieces, `steps` frames per piece.
// pieces: [[dx, dy], ...] in palm lengths. Returns [{x, y}] in palm lengths from the start.
export function polyline(pieces, steps) {
  const out = [{ x: 0, y: 0 }];
  let x = 0, y = 0;
  for (const [dx, dy] of pieces) {
    for (let i = 1; i <= steps; i++) out.push({ x: x + dx * i / steps, y: y + dy * i / steps });
    x += dx; y += dy;
  }
  return out;
}

// A J hook in palm lengths (image y grows downward): straight down, then round the bottom of a
// circle toward the thumb side and a little back up, like the bottom of a written J.
// side: +1 or -1 (image direction of the thumb side). frames: how many frames in all.
export function jPath(side, frames = 24, drop = 1.0, radius = 0.35, sweepDeg = 126) {
  const down = Math.round(frames * 0.5), curve = frames - down;
  const out = [];
  for (let i = 0; i <= down; i++) out.push({ x: 0, y: drop * i / down });
  for (let i = 1; i <= curve; i++) {
    const a = (sweepDeg * Math.PI / 180) * i / curve;   // 0 at the end of the down stroke
    out.push({ x: side * radius * (1 - Math.cos(a)), y: drop + radius * Math.sin(a) });
  }
  return out;
}

// A Z in palm lengths: across, diagonal back and down, across. dir: +1 starts to the right.
export function zPath(dir, frames = 30, width = 1.2, height = 1.0) {
  const per = Math.max(2, Math.round(frames / 3));
  return polyline([[dir * width, 0], [-dir * width, height], [dir * width, 0]], per);
}
