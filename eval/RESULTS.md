# Measured results

Run on Wed Dec 9, 2026, about 10:57 PM EST. Method fixed beforehand in [FROZEN.md](FROZEN.md) (commit `a53ab1b`). No changes were made to the method after the run started. The test photos were scored **once** (`eval/out/test-runs.json`).

## In one paragraph
On 260 held-back photos of 24 fingerspelled letters, the new fitted reader named the right letter **72.7%** of the time (189 of 260). The old built-in rules got **13.5%** (35 of 260). Always guessing the most common letter gets 4.6%. The hand tracker took a median of **9.9 ms per photo** but found no hand at all in 10% of photos. This is a small test on one public photo set. It is not a test of real conversations, moving signs, or Deaf signers at a counter.

## Accuracy (test photos only)

| Reader | Letters | Right | Photos | Accuracy | Answered | Right when it answered |
|---|---|---|---|---|---|---|
| Always answer "F" (trivial baseline) | 24 | 12 | 260 | 4.6% | 100% | 4.6% |
| Built-in rules | the 16 they know | 35 | 173 | 20.2% | 24.3% | 83.3% |
| Built-in rules | all 24 | 35 | 260 | 13.5% | 23.5% | 57.4% |
| Fitted reader | the same 16 | 126 | 173 | 72.8% | 87.9% | 82.9% |
| **Fitted reader** | **all 24** | **189** | **260** | **72.7%** | 86.9% | 83.6% |

"Accuracy" counts a photo where the tracker found no hand as a miss. The tracker found a hand in 234 of the 260 test photos (90%), so 90% is the ceiling for any reader here.

With 260 photos, the 72.7% has a rough 95% range of about 67% to 78% (plain binomial range; it does not cover the bigger doubt, which is that the photos come from few people).

Per-letter tables: [out/test.txt](out/test.txt). Weakest letters for the fitted reader: C (3 of 10), Y (4 of 10), O (5 of 11), N (6 of 11), P (6 of 10), R (6 of 10). Common mix-ups: R with U, V with R, M with S, O with A.

## Speed

| Step | Time | Where measured |
|---|---|---|
| Hand tracker, per photo | median 9.9 ms, 90th percentile 11 ms, worst 20.4 ms | MediaPipe Hand Landmarker (float16, tasks-vision 0.10.14, GPU), 640x640 photos, in a Chromium 156 browser on a Mac (15 processor cores reported) |
| Built-in rules, per frame | 0.003 ms | Node on the same Mac |
| Fitted reader, per frame | 0.11 ms (352 saved shapes) | Node on the same Mac |

So one frame costs about 10 ms, nearly all of it the tracker. These are photo-mode numbers on one fast laptop. Live video on a phone or an old tablet was **not measured**.

## How the fitted reader was chosen
60 settings were declared in advance and scored on the 392 development photos only (full table: [out/tune.txt](out/tune.txt)). The rule "most right minus wrong" picked: palm-frame hand points with direction weight 0.5, nearest single saved shape, distance limit 0.25. On development photos (held-out groups) it scored 286 of 392 = 73.0%, which matches the test score, so the test number does not look inflated by tuning.

Describing the hand in the palm's own frame mattered most: the older description (world points) peaked at 224 of 392 on development photos.

## One extra check (exploratory, not the headline)
Added after the frozen test, with the same chosen setting and no new tuning. Logged in [DEVIATIONS.md](DEVIATIONS.md). Question: does the score hold if the reader learns from one stretch of each letter's photos (by photo number) and is tested on a different stretch? Photo numbers probably follow who sent the photos in, so this is a rough stand-in for different people. It is not proof, because the data has no signer names.

| Split | Right | Photos | Accuracy |
|---|---|---|---|
| Learn from first 60% by number, test on last 40% | 192 | 260 | 73.8% |
| Learn from last 60%, test on first 40% | 194 | 260 | 74.6% |

The score did not drop, so the 72.7% is not just from near-twin photos landing on both sides. Command: `node eval/exploratory-block-split.mjs`.

## Fitted reader, letter by letter (test photos, same single run)
Read straight from `out/scores.json`, written by the one test run. Nothing was re-run to make this table. Each letter has only 10 to 12 test photos, so one photo moves a letter by about 9 points: treat the order as a rough guide.

| Letter | Right | Photos | Wrong answer | No answer | Mixed up with |
|---|---|---|---|---|---|
| C | 3 | 10 | 2 | 5 | B (2) |
| Y | 4 | 10 | 4 | 2 | A (2), I (1), O (1) |
| O | 5 | 11 | 3 | 3 | A (2), N (1) |
| N | 6 | 11 | 3 | 2 | X (1), M (1), A (1) |
| P | 6 | 10 | 3 | 1 | X (1), G (1), U (1) |
| R | 6 | 10 | 3 | 1 | U (3) |
| D | 7 | 11 | 1 | 3 | G (1) |
| W | 7 | 11 | 2 | 2 | V (1), R (1) |
| E | 7 | 10 | 2 | 1 | S (1), O (1) |
| Q | 7 | 10 | 0 | 3 | - |
| K | 8 | 11 | 2 | 1 | V (1), U (1) |
| M | 8 | 11 | 3 | 0 | S (2), N (1) |
| V | 8 | 11 | 2 | 1 | R (2) |
| A | 9 | 12 | 2 | 1 | O (1), T (1) |
| T | 8 | 10 | 0 | 2 | - |
| L | 9 | 11 | 1 | 1 | G (1) |
| G | 10 | 12 | 0 | 2 | - |
| H | 10 | 12 | 0 | 2 | - |
| U | 9 | 10 | 1 | 0 | R (1) |
| X | 9 | 10 | 1 | 0 | G (1) |
| F | 11 | 12 | 0 | 1 | - |
| I | 11 | 12 | 1 | 0 | S (1) |
| S | 11 | 12 | 1 | 0 | A (1) |
| B | 10 | 10 | 0 | 0 | - |

"No answer" includes photos where the tracker found no hand. Worst six: C, Y, O, N, P, R. C mostly gets no answer (5 of 10); Y is mostly answered wrong (4 of 10).

**Rule for anyone improving the reader:** these are test photos. Do not tune the reader to fix these letters and then score on the same photos again. Tune on the development photos only, and log any second test run in `DEVIATIONS.md`. More example shapes from more people is the fix most likely to help, and it needs new data.

## Whole-sign suggestions: measured once, an "at best" number

Run finished 3:33 AM EST. Scored on 2026-12-11T08:33:54.842Z at commit `05c8e55`. Method fixed beforehand in [whole-signs/FROZEN.md](whole-signs/FROZEN.md) (written Dec 10, 2026, about 7:46 AM EST, before any clip was downloaded; the file itself says 7:55, see [DEVIATIONS.md](DEVIATIONS.md)). Scoring runs: **1**. Changes after freezing: [DEVIATIONS.md](DEVIATIONS.md).

**Read this first.** This is an "at best" number, not proof the reader works at a real counter. The reader was built for Google's 2023 Kaggle contest on data from the same project as these test clips. Every public clip of these words was recorded Dec 2022 to Feb 2023. The test people here may have been in the reader's training data, and some clips may even be the same recordings. We could not check either way (UNVERIFIED). If they were, part of the score is memory, not reading.

### In one paragraph
The reader is Google's 2023 Isolated Sign Language Recognition contest winner (250 signs, not trained by us). We ran it in the browser on PopSign ASL v2.1's own test-split clips (Georgia Tech, CC BY 4.0; held out from PopSign's training split, not checked against the reader's training data), each clip given to the reader once. On 766 clips of the 35 counter words from 6 people, its first guess was right **93.3%** (715 of 766). The right word was in its top three 99.3% of the time. Always answering one most-common sign gets 3.1%. On all 250 signs (1321 clips, 10 people; 4 of them have only one clip each, so 6 have real numbers) the first guess was right 92.5% and top three 98.3%. On these clips the reader named the right counter word first 93.3% of the time, far above the 3.1% trivial baseline (a low bar), and every test person was at 82.8% or higher. This shows the app's tracking and packing code feeds the reader in a form it can read. It does not show the reader works for a new signer at a counter: the test people may be in its training data, so this is an upper bound. The next real test is new people, ideally Deaf signers, at a counter.

### Accuracy (test clips only, one scoring run)

| Guess | Set | Right | Clips | Top-1 | Top-3 |
|---|---|---|---|---|---|
| Blind guess among the reader's 250 signs (chance) | counter | - | 766 | 0.4% | 1.2% |
| Always answer one most-common sign (trivial baseline) | counter | - | 766 | 3.1% | 9.4% |
| **Contest reader** | **counter (35 words)** | **715** | **766** | **93.3%** | **99.3%** (761 right) |
| Blind guess among 250 (chance) | all-250 | - | 1321 | 0.4% | 1.2% |
| Always answer one most-common sign (trivial baseline) | all-250 | - | 1321 | 0.8% | 1.7% |
| Contest reader | all-250 | 1222 | 1321 | 92.5% | 98.3% (1299 right) |

"Top-1" = the reader's first guess is the right sign. "Top-3" = the right sign is in its first three guesses. Top-3 measures the reader, not the app: the app shows nothing when the first guess is under 50% sure, and drops a 2nd or 3rd guess under 5% (`pickSuggestions` in `src/signs/whole-signs.js`). A clip where no hand was ever found, or that failed while reading, counts as a miss. A clip that failed before it could be read (no file name saved) is left out of every percentage, and the clip table counts it. The reader always picks from all 250 signs, even on the counter set, so blind chance is 0.4% for both sets. The trivial baseline is score.mjs's own: the share of clips whose label is the single most common label in that set.

**Uncertainty.** The main 95% range treats each person, not each clip, as one draw, because one person's clips move together: counter top-1 89.0% to 96.6%, top-3 98.6% to 99.9%; all-250 top-1 89.0% to 95.4%. With only 6 people this range is itself rough. Counting each person equally, counter top-1 is 93.2%. For comparison only, the narrower Wilson range that treats every clip as independent: counter top-1 91.4% to 94.9%, counter top-3 98.5% to 99.7%; all-250 top-1 91.0% to 93.8%, top-3 97.5% to 98.9%. That one is too narrow: the counter set has only 6 people, each with up to 4 clips per sign. The per-person table below is the better guide: people ranged from 82.8% to 98.4% on the counter set.

### When the app would show a suggestion
The app shows a guess only when the reader is at least 50% sure (`SUGGEST_THRESHOLD = 0.5` in `src/signs/whole-signs.js`).

| Set | Clips with a suggestion shown | Share | Top guess right, when shown |
|---|---|---|---|
| counter | 688 of 766 | 89.8% | 98.0% |
| all-250 | 1151 of 1321 | 87.1% | 97.7% |

That was the app's rule when the test was scored. Since Dec 11 the app also shows a "close call" (next section).

### Close calls (EXPLORATORY, added after scoring; not the headline)
The top mix-ups made us ask: when the reader is torn between two words, could it show both? New rule in the app (`pickSuggestions`, `CLOSE_CALL_RATIO = 0.5`): when the top word is under 50%, but the top two together reach 50% and the second has at least half the first's share, show just those two, marked "Close call". The rule was written in `eval/DEVIATIONS.md` before we looked at what it does. "At least half" is Claude's pick, not tuned. We then looked once, from the saved scores (`node eval/whole-signs/close-call-explore.mjs`; the reader was not run again). The frozen numbers above do not change.

| Set | Close calls | Right word is one of the two | Right word listed first | Nothing shown (was) |
|---|---|---|---|---|
| counter | 22 of 766 (2.9%) | 21/22 (95.5%) | 5/22 | 56 (7.3%; was 78) |
| all-250 | 59 of 1321 (4.5%) | 57/59 (96.6%) | 31/59 | 111 (8.4%; was 170) |

What it means, honestly:
- On these clips a close call usually holds the right word, but often as the second word. So the two buttons are shown as equals; the first is not marked as the better guess.
- It barely touches the biggest mix-ups. Only 1 of the 5 why -> sick mistakes became a close call (shown as sick / why); none of the 4 have -> give mistakes did. 3 of the 5 why -> sick mistakes were shown as sure (wrong) guesses, which this rule cannot catch.
- These are the same clips the rule was judged on, the reader may have seen these people in training (see above), and 22 and 59 are small counts. Treat it as a reason to try close calls with real signers, not as proof they help.

### Per person (the real uncertainty)
Person codes are PopSign's own (the part of the file name before the first dash). Sorted worst first, as score.mjs sorts them.

Counter set:

| Person | Right | Clips | Top-1 | Top-3 |
|---|---|---|---|---|
| 66d7 | 101 | 122 | 82.8% | 99.2% |
| af36 | 112 | 122 | 91.8% | 97.5% |
| af6d | 132 | 140 | 94.3% | 99.3% |
| 616e | 116 | 121 | 95.9% | 100.0% |
| 111c | 132 | 137 | 96.4% | 100.0% |
| a1ba | 122 | 124 | 98.4% | 100.0% |

All-250 set (people with fewer than 5 clips get no percentage):

| Person | Right | Clips | Top-1 | Top-3 |
|---|---|---|---|---|
| 16f0 | 0 | 1 | too few clips | too few clips |
| 3d3f | 0 | 1 | too few clips | too few clips |
| 66e7 | 0 | 1 | too few clips | too few clips |
| 933d | 0 | 1 | too few clips | too few clips |
| 66d7 | 170 | 199 | 85.4% | 98.5% |
| af36 | 191 | 210 | 91.0% | 97.1% |
| af6d | 228 | 248 | 91.9% | 98.8% |
| 111c | 214 | 229 | 93.4% | 99.1% |
| a1ba | 210 | 217 | 96.8% | 98.6% |
| 616e | 209 | 214 | 97.7% | 99.5% |

### Per sign
Counter set: all 35 signs, from `counter.allSigns`, worst first (score.mjs order: lowest top-1 share, then A to Z). Every counter sign has at least 8 clips (snack has the fewest, 8), so every row gets a percentage. One clip moves a sign by 4 to 13 points: treat the order as a rough guide.

| Sign | Right | Clips | Top-1 | Top-3 |
|---|---|---|---|---|
| close | 10 | 16 | 62.5% | 87.5% |
| snack | 5 | 8 | 62.5% | 100.0% |
| why | 9 | 14 | 64.3% | 100.0% |
| have | 19 | 24 | 79.2% | 100.0% |
| open | 19 | 24 | 79.2% | 95.8% |
| wait | 19 | 24 | 79.2% | 100.0% |
| food | 20 | 24 | 83.3% | 100.0% |
| fine | 17 | 20 | 85.0% | 95.0% |
| finish | 21 | 24 | 87.5% | 95.8% |
| who | 21 | 24 | 87.5% | 100.0% |
| look | 18 | 20 | 90.0% | 100.0% |
| bye | 22 | 24 | 91.7% | 100.0% |
| pizza | 20 | 21 | 95.2% | 100.0% |
| hot | 23 | 24 | 95.8% | 100.0% |
| not | 23 | 24 | 95.8% | 100.0% |
| please | 23 | 24 | 95.8% | 100.0% |
| time | 23 | 24 | 95.8% | 100.0% |
| bad | 20 | 20 | 100.0% | 100.0% |
| can | 24 | 24 | 100.0% | 100.0% |
| drink | 24 | 24 | 100.0% | 100.0% |
| give | 16 | 16 | 100.0% | 100.0% |
| hello | 24 | 24 | 100.0% | 100.0% |
| later | 24 | 24 | 100.0% | 100.0% |
| like | 24 | 24 | 100.0% | 100.0% |
| milk | 24 | 24 | 100.0% | 100.0% |
| no | 24 | 24 | 100.0% | 100.0% |
| now | 24 | 24 | 100.0% | 100.0% |
| same | 19 | 19 | 100.0% | 100.0% |
| sick | 24 | 24 | 100.0% | 100.0% |
| store | 16 | 16 | 100.0% | 100.0% |
| thankyou | 24 | 24 | 100.0% | 100.0% |
| tomorrow | 24 | 24 | 100.0% | 100.0% |
| water | 20 | 20 | 100.0% | 100.0% |
| where | 24 | 24 | 100.0% | 100.0% |
| yes | 24 | 24 | 100.0% | 100.0% |

Counter signs never named right: 0 of 35.

All-250 set (250 signs; most have only 3 to 6 clips, so single-sign numbers are very rough):
- Signs never named right on any clip: 0 of 250. This count includes signs with only 1 to 4 clips.
- Ten worst signs **with at least 5 clips**: wake 2/6, awake 3/6, cut 6/10, hesheit 3/5, person 3/5, fine 4/6, jacket 4/6, jump 4/6, mouth 4/6, ride 4/6
- The 35 counter words inside the all-250 set (1 clip per person): 181 of 198 = 91.4%. The other 215 signs: 1041 of 1123 = 92.7%. This compares words on equal terms (1 clip per person each). It is exploratory, not a headline.
- Full table: `out/whole-sign-results.json` (`all250.allSigns`).

### Common mix-ups (right sign -> reader's guess, count)
Only clips where a hand was found and the first guess was wrong.
- Counter set: why -> sick (5), have -> give (4), close -> before (3), food -> kiss (3), wait -> mitten (3), who -> bird (3), bye -> donkey (2), look -> TV (2), open -> all (2), open -> close (2)
- All-250 set: awake -> wake (3), wake -> awake (3), cut -> pencil (2), mouth -> lips (2), person -> beside (2), that -> stay (2), airplane -> same (1), all -> puppy (1), alligator -> cloud (1), arm -> garbage (1)

### Clips, failures and tracking

| | Counter | All-250 |
|---|---|---|
| Clips planned (from the manifest) | 766 | 1321 |
| Clips run and counted | 766 | 1321 |
| Clips never run (left out of every percentage) | 0 | 0 |
| Clips that failed while reading, e.g. no frames (counted as misses) | 0 | 0 |
| Clips that failed before reading, no file name saved (left out of every percentage) | 0 | (same) |
| Rows whose scores were all zero (looks like a crash; counted as misses) | 0 | (same) |
| Clips cut at the 384-frame limit (see below) | 69 of 1889 | (same) |
| Clips where no hand was ever found (counted as misses) | 0 | 0 |
| Average share of frames with a hand | 0.47 | 0.467 |
| Average share of frames with a face | 0.997 | 0.996 |
| Seconds per clip (all three trackers plus the reader) | 9 | 10 |

The two sets share 198 clips (the first clip per person of each counter word), so the all-250 number is not a fully separate second check, and 1889 different clips were run in all. Seconds per clip is **not** an app speed number: the test ran the trackers on the processor, other work shared the Mac, and the test pages were slowed on purpose at times (DEVIATIONS.md, Dec 11, 1:22 AM). Each clip was resized so its longer side is 640 pixels before tracking (small videos were enlarged too, not only shrunk) and read for at most 384 frames (`LONG_SIDE` and `MAX_FRAMES` in `eval/whole-signs/serve.mjs`). FROZEN.md says "every frame" and mentions only shrinking; this difference was found before scoring and is logged in DEVIATIONS.md. Whether the cut-off frames held part of the sign is UNVERIFIED.

### Could the reader have seen our test people? (checked Dec 11, public sources only)
Unknown. The Kaggle contest data and PopSign were both recorded by Deaf signers recruited by the same group (DPAN); PopSign v1.0 had 47 signers, split 31 / 8 / 8 by person, with no names listed. No public page says which people went into the contest's training set, or which are in PopSign v2.1's test split, and there is no public map between their ID numbers. Our 93.3% is also above the winning model's own score on the contest's hidden test (about 88%, per the winner's write-up, not re-checked by us). That fits overlap, but cleaner clips could explain it too. So the "at best" label stays. Training our own reader on PopSign train only is done (next section): it shows overlap is not needed to explain the score. Only the PopSign team could say whether there was any. Details and sources: [docs/LEAKAGE-CHECK-2026-12-11.md](../docs/LEAKAGE-CHECK-2026-12-11.md).

### Independent check: our own reader, trained without the test people (EXPLORATORY, scored once on Dec 13, 2026)
The doubt above was that the contest reader may have met our 6 test people in training. So we trained a separate, smaller reader from scratch on PopSign ASL v2.1's training split only (Georgia Tech, CC BY 4.0): 10,005 clips, 39 signs (the 35 counter words plus help, bathroom, eat and more). No person code appears in more than one split. Both readers then took the same 766 test clips and chose among the same 35 words. The method and the meaning of each outcome were written down before training.

| Reader | Right on the 766 clips, choosing among 35 words |
|---|---|
| Contest reader (trained by others; may have seen these people) | 97.8% |
| **Ours (never trained on these people), average of 3 training runs** | **96.2%** (95.8%, 96.2%, 96.5%) |
| Always answer "hello" | 3.1% |

**The gap is 1.6 points** (95% range -0.7 to 3.9, drawing people, then clips). Our rule, fixed beforehand, said a gap of 5 points or less means: an independent reader that never saw these people does about as well, so signer overlap is not needed to explain the 93.3%.

- **Do not compare 96.2% with 93.3%.** The 93.3% came from choosing among all 250 signs, which is harder. On the 35-word choice the contest reader gets 97.8%.
- **This does not prove there was no overlap.** The caveat above stays. It only shows a high score is possible without it.
- **The 4 new words:** 97.9% right on 94 clips, choosing among 39 signs.
- **Weak words for our reader:** close 65%, why 67%, snack 79%, bad 83%, hot 83% (8 to 24 clips each). For the contest reader, why was also weakest, 64%.
- **By person:** ours ranged from 93.7% to 98.9%. Knowing a person helped ours by 1.9 points (98.1% on new clips of people it trained on).
- **Same limits as above:** 6 people, phone clips already cut to one sign. No live camera, no counter, no Deaf reviewer. Our reader is **not in the app**.

Full numbers: [stepb-score-result.json](stepb-score-result.json). The training code is not in this public copy yet.

### What this does not show
- **It may be memory, not reading.** See "Read this first". Treat every number above as an upper bound.
- **Phone selfies, already cut to one sign.** The clips are one-handed phone videos, trimmed to one sign. A tablet on a counter, farther away, with two hands and the app's own start/end rule, will likely do worse. The app's start/end rule was not tested.
- **Few people.** 6 people on the counter set. A new person may score lower.
- **Tracker mismatch.** Our face tracker is newer than the one the reader was trained with. A layout mismatch would show up only as a lower score.
- **Who signed is unknown here.** Whether the PopSign signers are Deaf, fluent, or learners is not stated in this repo (UNVERIFIED). Results for fluent Deaf signers at a real pace may differ.
- **Beating the trivial baseline says little.** It is only 3.1% on the counter set, so almost any working reader beats it.
- Nothing here covers J, Z, sentences, or the letter reader. No Deaf person has reviewed any of it.

**Rule for anyone improving the whole-sign path:** these are test clips. Do not change a threshold, frame rule or setting to fix these numbers and then score the same clips again. Log any second scoring run in `DEVIATIONS.md` and report both numbers.

## What this does not show
- **Few people.** The photo set does not say who signed each photo. Probably fewer than 10 people, and the same people are in the development and test photos. A new person's hand will likely score lower. This is the biggest weakness.
- **Viewpoint.** Many photos show the hand from the signer's own side, close to a phone. A counter camera sees the palm side from farther away. Not tested.
- **Why the rules look so bad.** The rules were written for a palm-facing webcam view and rarely answer on these photos (24% answered). When they do answer on their own letters they are right 83% of the time. Their low score is partly a viewpoint mismatch, not proof they fail at a counter.
- **Letters only, still only.** J and Z (movements), whole words, the motion signs (hello, thank you, please), and real conversations were not tested.
- **Photos stretched to 640x640** by the dataset export, which may slightly bend hand shapes.
- **No Deaf signer has checked** the labels or the app.
- The shipped reader file is fit on only 352 hand shapes.

## Earlier smoke trial (disclosed)
Before the method was frozen, a 90-photo tool check ran on part of this set: hand found 79 of 90, tracker median 9.5 ms, rules 16 of 84, first fitted reader 14 of 84. Files: `out/smoke/`.

## Run it again
```
node server/server.mjs --port 8813 --dev      # start the back end
node eval/fetch-data.mjs                      # download the 712 photos (not kept in git)
open http://127.0.0.1:8813/eval/eval.html?auto   # runs the tracker, saves hand points to eval/out/
node eval/score.mjs tune
node eval/score.mjs test                      # note: this adds a line to eval/out/test-runs.json
```

## Data credit
"American Sign Language Letters" dataset by David Lee (Roboflow Universe, 2020), via the Roboflow 100 copy `sign-language-sokdr` (CC BY 4.0). Details: [data/DATA-SOURCE.md](data/DATA-SOURCE.md).
