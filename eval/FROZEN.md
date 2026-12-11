# Frozen test method (written before the full run)

Written Wed Dec 9, 2026, about 10:55 PM EST, before any hand points from the full photo set were scored.
Nothing below may change after the full run starts. Any change goes in `eval/DEVIATIONS.md` with the date, what, why, and whether results had been seen.

## Goal
Find out how fast and how accurate CounterSign's two letter readers are on still photos of ASL fingerspelling:
1. the built-in rules (`src/signs/rules.js`), kept exactly as they were, as the baseline;
2. the fitted reader (`src/signs/knn.js`): nearest-neighbor matching on hand points.

## Data
The photo set in `eval/data/` (source and license in `eval/data/DATA-SOURCE.md`). Letters J and Z are left out because they are movements and a still photo cannot show them. That leaves 24 letters.

## Split
Per letter, source photos are shuffled with fixed seed 20261209. The first 60% are **development** photos and the other 40% are **test** photos. Edited copies of one source photo (same name before `_jpg.rf.`) always stay on the same side. Code: `splitDevTest` in `eval/score.mjs`.

## Metric
A photo counts as **right** only if the reader names the correct letter. A wrong letter is **wrong**. No answer, or no hand found by the tracker, is **no answer**. Headline number: right answers out of all test photos (missed hands count against the reader). Also reported: share answered, share right when it answered, per-letter table, and how often the tracker found a hand.

## Baselines
- Always answer the letter with the most development photos (trivial baseline).
- The built-in rules, unchanged, scored on the same test photos: on the letters they know and on all 24.

## Tuning (development photos only)
60 settings, all declared in `GRID` in `eval/score.mjs`: 4 ways to describe the hand (world points; palm-frame points with direction weight 0, 0.5, 1) x 3 voting rules (k=1, k=3 with 2 votes, k=5 with 3 votes) x 5 distance limits (0.25, 0.35, 0.45, 0.6, none). Each is scored on development photos with 5 held-out groups per letter. **Selection rule:** most (right minus wrong); ties go to more right, then the earlier row. Command: `node eval/score.mjs tune`.

## Test (once)
The chosen setting is fit on all development photos and scored on the test photos one time. Command: `node eval/score.mjs test`. Every run is counted in `eval/out/test-runs.json`; if it runs more than once, the count and reason are reported. The shipped file `models/letters-knn.json` is the one fit on development photos, so the reported number describes the shipped file.

## Speed
Hand tracker time per photo (median and 90th percentile) as measured by `eval/eval.html` in the browser, with the device and browser named. Reader time per frame measured in Node. One run, no seeds (nothing here is random except the fixed shuffles).

## Success and failure
No pass mark was set in advance. The fitted reader is made the page's default only if it beats the built-in rules on test accuracy over all 24 letters. Whatever the numbers are, they go in `eval/RESULTS.md` and the README as measured.

## Results already seen before freezing (disclosed)
A smoke trial ran earlier tonight on 90 photos (6 each of A to O) from this same set, to check the tools worked. Seen: hand found 79/90; tracker median 9.5 ms; rules 16/54 on their letters and 16/84 on 14 still letters; a first fitted reader (world points, k=5, limit 0.45, plain 5-fold) 14/84. Files: `eval/out/smoke/`. Those 90 photos are spread over both sides of the split. The palm-frame features were added after seeing that weak first result. The grid and selection rule were written without scoring any of them.

## Known limits of this test
Small set (about 25 to 30 photos per letter). Signer count unknown, likely few. Photos may be from one viewpoint that differs from a counter camera. Still photos only: no movement, no words, no real conversation. So the number says how the letter reader does on this photo set, not how the app does for a Deaf customer.

## Frozen files
Hashes are in `eval/FROZEN-HASHES.txt` (made with `shasum -a 256`) and the git commit that adds this file.
