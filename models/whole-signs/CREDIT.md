# Whole-sign files: where they came from

These three files are one of the two word readers behind the experimental "Read whole words too" switch. They were made by other people. In the public copy only this credit page is included: the model and its sign list stay out until the Kaggle notebook's license is confirmed.

| File | What it is |
|---|---|
| `model.tflite` | The 1st-place entry of Google's 2023 Kaggle contest "Isolated Sign Language Recognition" (ASL Signs). Knows 250 signs. |
| `sign_to_prediction_index_map.json` | The contest's list of the 250 signs, word to number. |
| `README.md` | The Hugging Face repo's own README, kept as-is for credit. |

- Source: https://huggingface.co/sign/kaggle-asl-signs-1st-place (repo `sign/kaggle-asl-signs-1st-place`)
- That README says the file comes from Hoyeol Sohn's notebook: https://www.kaggle.com/code/hoyso48/1st-place-solution-inference
- Contest: https://www.kaggle.com/competitions/asl-signs
- The winner's training code (MIT license): https://github.com/hoyso48/Google---Isolated-Sign-Language-Recognition-1st-place-solution
- License as shown on Hugging Face: **MIT** (the README's `license: mit` line).
- Not verified by us: the license of the original Kaggle notebook the file was taken from. The Hugging Face repo labels it MIT, and the winner's GitHub code is MIT, but we did not confirm the Kaggle notebook itself carries the same license. UNVERIFIED.
- Fetched: Dec 9, 2026, with plain `curl` from the Hugging Face "resolve/main" links.

## Checks

| File | Bytes | sha256 |
|---|---|---|
| `model.tflite` | 11,242,036 | `f55a2bb1ebe6d1e912a98e31c6ef3f995c9ae261f408fe115f2008099d3f0bb7` |
| `sign_to_prediction_index_map.json` | 3,352 | `1fe747c2f44c68dbb396947e35193c96d363f3dede0be8defa5e08546400bf5d` |
| `README.md` | 427 | `4724882316ed4d8c20deba87a7c8e279121107ca8449813315de7bd18743b3a4` |

The `model.tflite` size and hash match the expected values written down before download. Check again with:

    shasum -a 256 models/whole-signs/model.tflite

## How the app runs it

LiteRT.js 2.6.0 (Google, Apache 2.0), loaded from jsDelivr the first time the camera or a video starts with the switch on. The file is not changed on disk. Before running, the app writes the real frame count into a copy in memory, because LiteRT.js 2.6.0 cannot match the file's "any number of frames" input. See `src/signs/whole-signs.js` (`withFrameCount`).

Not tested with Deaf signers at a counter. What was measured: eval/RESULTS.md and eval/DEVIATIONS.md.
