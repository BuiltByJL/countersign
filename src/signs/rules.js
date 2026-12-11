// Built-in letters and held shapes, read from hand shape with hand-written rules.
import { handShape } from "./hand-shape.js";

export function classifyBuiltIn(lm, shape = handShape(lm)) {
  if (!shape) return null;
  const { vector, dot, cosine, length, palm, distance, joint, bends, fingers } = shape;
  const across = vector(17, 5);
  const thumbSide = dot(vector(5, 4), across) / (length(across) * palm);
  const thumbOut = thumbSide > 0.35 && distance(2, 4) > 0.45 && joint(2, 3, 4) < -0.80;
  const thumbFolded = thumbSide < -0.04 && distance(4, 9) < 0.85;
  const thumbAcross = cosine(vector(2, 4), across) < -0.55;
  const spread = (a, b) => distance(a + 3, b + 3) / distance(a, b);
  const thumbGaps = [8, 12, 16, 20].map((tip) => distance(4, tip));

  switch (fingers) {
    case "CCCC":
      if (thumbSide >= -0.12 && thumbSide <= 0.32 && distance(4, 5) < 0.55 &&
          cosine(vector(2, 4), vector(0, 9)) > 0.65) return "A";
      if (thumbFolded && thumbAcross && thumbGaps.every((gap) => gap < 0.45) &&
          [8, 12, 16, 20].every((tip) => distance(0, tip) < distance(0, tip - 2) - 0.10)) return "E";
      if (thumbFolded && cosine(vector(3, 4), across) < -0.55 && distance(4, 6) < 0.42 && distance(4, 10) < 0.48 &&
          Math.min(thumbGaps[0], thumbGaps[1]) > 0.48) return "S";
      break;
    case "ECCE":
      if (thumbOut) return "I love you";
      break;
    case "CCCE":
      if (thumbOut) return "Y";
      if (thumbFolded) return "I";
      break;
    case "ECCC":
      if (thumbOut && Math.abs(cosine(vector(2, 4), vector(5, 8))) < 0.35) return "L";
      if (distance(4, 12) < 0.23 && distance(4, 16) < 0.32 && distance(4, 20) < 0.4) return "D";
      break;
    case "EECC": {
      const order = dot(vector(12, 8), across) / (length(across) * palm);
      if (thumbFolded && spread(5, 9) < 1.35 && order < -0.08) return "R";
      if (thumbFolded && spread(5, 9) > 1.6 && order > 0) return "V";
      if (thumbFolded && spread(5, 9) < 1.25 && cosine(vector(5, 8), vector(9, 12)) > 0.96 &&
          order > 0) return "U";
      break;
    }
    case "EEEC":
      if (thumbFolded && spread(5, 9) > 1.3 && spread(9, 13) > 1.3) return "W";
      break;
    case "EEEE": {
      const gaps = [spread(5, 9), spread(9, 13), spread(13, 17)];
      if (thumbFolded && gaps.every((gap) => gap < 1.3)) return "B";
      if (thumbOut && gaps.every((gap) => gap > 1.35)) return "Open hand";
      break;
    }
  }
  if (fingers.slice(1) === "EEE" && (bends[0].pip > -0.7 || bends[0].dip > -0.65) &&
      thumbGaps[0] < 0.23 && thumbGaps.slice(1).every((gap) => gap > 0.55)) return "F";
  if (fingers.slice(1) === "CCC" && thumbFolded && bends[0].pip > -0.55 && bends[0].dip < -0.55 &&
      cosine(vector(5, 6), vector(0, 9)) > 0.85 && cosine(vector(5, 8), vector(0, 9)) > 0.44 &&
      distance(8, 5) > 0.38 && thumbGaps[0] > 0.35) return "X";

  // A rounded cluster of fingertips distinguishes O from a fist or an open C.
  if (bends.every(({ pip, reach }) => pip > -0.83 && reach > -0.06) &&
      distance(0, 4) > 0.85 && thumbGaps.every((gap) => gap < 0.35)) return "O";
  if (bends.every(({ pip, dip, reach }) => pip > -0.9 && pip < 0.20 && dip < -0.40 && reach > 0.10) &&
      distance(0, 4) > 0.85 && thumbGaps.every((gap) => gap > 0.40 && gap < 1.2) &&
      cosine(vector(3, 4), vector(4, 8)) > 0.30) return "C";
  return null;
}


// Every label the rules can return.
export const RULE_LABELS = ["A", "B", "C", "D", "E", "F", "I", "L", "O", "R", "S", "U", "V", "W", "X", "Y",
  "I love you", "Open hand"];
