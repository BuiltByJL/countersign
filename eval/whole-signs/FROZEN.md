# Whole-sign reader test: method, written before any run

Written Thu Dec 10, 2026, 7:55 AM EST, before any clip was downloaded or scored. No result for this reader exists yet (see `../RESULTS.md`, "not measured").

## Goal
Measure how often the ready-made 250-sign reader (`models/whole-signs/model.tflite`, sha256 f55a2bb1...0bb7, not trained by us) names the right sign on held-out people from a public dataset.

## Data
- PopSign ASL v2.1, Georgia Tech, CC BY 4.0, open access, no sign-in. Official site: https://signdata.cc.gatech.edu (data card: /view/datasets/popsign_v2_1/). Folder used: `/data/popsign_v2_1/game/test/<sign>/`. Only the dataset's own **test** people are used. Train and validation folders are not downloaded.
- Jayden's yes: typed "Yes to all three" 7:43 AM Dec 10 in the orchestrator chat (YES-LIST.md), relayed by the orchestrator. Datasets with a permitting license were also allowed by this lane's first brief.
- Clips are picked by a fixed rule, not by hand: in each sign's folder, sort file names A to Z, group by the person code (the part before the first dash).
  - **Counter set (headline):** the 35 counter words the reader knows: hello, bye, please, thankyou, yes, no, fine, bad, not, same, where, who, why, wait, water, drink, food, like, finish, sick, milk, pizza, snack, hot, store, now, later, tomorrow, time, look, give, open, close, have, can. First **4** clips per person per sign.
  - **All-250 set (second number):** every one of the reader's 250 signs, first **1** clip per person per sign (for the counter words this is the first of their 4).
- Expected size: about 2,100 clips, about 11 GB (clips average about 5 MB). Kept in `eval/data/popsign/`, which git ignores. Exact counts are written by the download script to `eval/data/popsign/manifest.json`.

## How a clip is scored
1. Every frame of the clip, at the clip's own frame rate, goes through the same three MediaPipe trackers the app uses (hand, body, face; tasks-vision 0.10.14), on the processor, not the graphics chip. Frames may be shrunk before tracking (longest side 640) for speed; this is fixed before the run and logged.
2. Frames are packed with the app's own code (`src/signs/whole-signs.js`: `assignHandSides`, `frameArray`, `stackFrames`) and the whole clip is given to the reader once. The app's start/end rule (`createSignSegmenter`) is NOT used: clips are already cut to one sign.
3. The top guess is compared with the folder name (label map names; "TV" matched to folder "TV").

## Numbers reported (all of them, whatever they are)
- Top-1 and top-3 accuracy on the counter set (headline) and on the all-250 set. A clip where no hand is ever found counts as a miss.
- How often the app would show a suggestion (top guess at or above the app's 50% bar), and how often the shown top guess is right.
- Per-sign results with the worst signs listed; per-person results (only about 6 to 10 people, so this is the real uncertainty).
- Trivial baseline: always answering the most common sign in the set.
- Sample sizes, clips that failed to load or track, and time per clip.

## No tuning
Nothing is tuned on these clips: no threshold, no frame rule, no preprocessing choice is changed after seeing scores. If a real bug is found after the first run, the first number is kept and reported next to the fixed one, with a line in `../DEVIATIONS.md`. Number of scoring runs is reported.

## What this number will NOT show (known before running)
- **It is an "at best" number.** Every public clip of these words was recorded Dec 2022 to Feb 2023, and this reader was built for a 2023 contest on data from the same project. The test people here may have been in its training data (UNVERIFIED either way). A high score may be partly memory.
- Clips are phone selfies, one-handed, already cut to one sign. A tablet on a counter, two hands, farther away, with the app's own start/end rule, will do worse.
- Our face tracker is newer than the one the reader was trained with; a layout mismatch would lower the score and we would see it only as a low number.
- It says nothing about J, Z, sentences, or the letter reader, and no Deaf person has reviewed any of it.
