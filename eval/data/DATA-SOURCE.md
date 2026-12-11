# Letter test set: where it came from

## Dataset

**American Sign Language Letters**, by David Lee (2020), as copied into the Roboflow 100 benchmark under the name `sign-language-sokdr`.

- Original page (Roboflow Universe): https://universe.roboflow.com/david-lee-d0rhs/american-sign-language-letters
- Copy we actually downloaded from (Hugging Face, no login): https://huggingface.co/datasets/LibreYOLO/sign-language-sokdr
  - Pinned commit: `17d48b62aaba90d6ab3db3c6a2c6955636bec9e4`
- Author's write-up: https://blog.roboflow.com/computer-vision-american-sign-language/
- Author's code repo (MIT, no original images in it): https://github.com/insigh1/Interactive_ABCs_with_American_Sign_Language_using_Yolov5

## License (exact text from each page)

- Roboflow Universe original page: `License: Public Domain`
- Hugging Face copy, `README.md` front matter: `license: cc-by-4.0`
- Hugging Face copy, `README.dataset.txt` (Roboflow's export note): `License: CC BY 4.0` and "This dataset was originally created by [David Lee]"
- Hugging Face copy, `data.yaml`: `roboflow: license: CC BY 4.0`

Both licenses allow use, changes and republishing. Our files come from the CC BY 4.0 copy, so we follow the stricter one: always give the credit line below.

**Credit line:** "American Sign Language Letters" dataset by David Lee (Roboflow Universe, 2020; https://universe.roboflow.com/david-lee-d0rhs/american-sign-language-letters), via the Roboflow 100 copy `sign-language-sokdr` (CC BY 4.0). Images resized to 640x640 by Roboflow.

## Date fetched

2026-12-09, US evening (2026-12-10 UTC).

## What the full set has

- 720 real photos, 26 letters A to Z. J and Z are included as still photos (they are motion letters in real ASL).
- Per-letter counts in the copy match the author's README: A29 B25 C25 D28 E25 F30 G30 H29 I30 J38 K27 L28 M28 N27 O28 P25 Q26 R25 S30 T25 U25 V28 W27 X26 Y26 Z30.
- Every image is 640x640 pixels. Roboflow says it applied "Resize to 640x640 (Stretch)", so photos that were not square are squashed. No augmentation was applied.
- Each image has one YOLO box label. The class in the label file matched the letter in the filename for all 712 images we saved.

## How the sample was chosen (repeatable)

1. Get the file list: `https://huggingface.co/api/datasets/LibreYOLO/sign-language-sokdr?blobs=true`.
2. Keep files that match `(train|valid|test)/images/<LETTER><N>_jpg.rf.<hash>.jpg`. `<LETTER><N>` is the author's original file name (for example `A22` means the 23rd "A" photo).
3. For each letter, sort its files by `N` (as a number).
4. If a letter has 30 or fewer photos, take all of them. If it has more, take the 30 at positions `round(i * (n-1) / 29)` for `i = 0..29` (evenly spread). Only J had more than 30: it has 38. We kept J numbers 0 1 3 4 5 6 8 9 10 11 13 14 15 17 18 19 20 22 23 24 26 27 28 29 31 32 33 34 36 37.
5. Download each image from `https://huggingface.co/datasets/LibreYOLO/sign-language-sokdr/resolve/<commit>/<path>` plus its label file from `.../labels/...txt`, one at a time, with a 0.4 second pause after each image. Python standard library only.
6. Check that each file starts like a JPEG and that the label class matches the filename letter. All 712 passed.

Train, valid and test images from the copy are mixed together here (498 from train, 142 from valid, 72 from test). The split does not matter for us: we are testing an app that was never trained on this set.

## What we saved

- 712 images, about 21 MB, in `letters/<LETTER>/`.
- Per letter: A29 B25 C25 D28 E25 F30 G30 H29 I30 J30 K27 L28 M28 N27 O28 P25 Q26 R25 S30 T25 U25 V28 W27 X26 Y26 Z30.
- The 16 letters CounterSign reads today (A B C D E F I L O R S U V W X Y) have 435 images.
- `manifest.json` lists every image: `file`, `label`, `source_url`, `signer` (always `null`, see below). It also has `original_name`, `rf100_split` and `yolo_labels`.

## Known weaknesses (read before quoting any number)

- **Signers unknown.** Per-image signer IDs do not exist. The author says the photos came from volunteers via a Dropbox form, and "several were on my own hands due to time constraints". The blog thanks 8 named people (two listed as a pair). The number of different hands is UNVERIFIED. It is probably fewer than 10, and one person (the author) likely appears often. So results show how CounterSign does on a few adults' hands, not on people in general.
- **Small:** 25 to 30 photos per letter. One mistake moves a letter's accuracy by 3 to 4 points.
- **Stretched to 640x640.** Hand proportions may be slightly distorted. This could lower MediaPipe hand detection or change finger angles a little.
- **Phone photos, close up.** The author says most hands were very close to the camera. That is unlike a webcam at arm's length.
- **Mixed backgrounds and lighting**, mostly indoor: plain walls, wooden doors, cluttered desks. Some hands are partly cut off at the frame edge.
- **Mostly right hands**, per the author. Left-handed signing is barely covered.
- **J and Z are single still photos** of motion letters. They cannot test motion recognition.
- **Not checked by a Deaf signer.** The labels are the uploaders' own. A few shapes may be non-standard (for example, A10 shows a fist from the knuckle side, with the thumb hard to see).

## Other candidates and why they were not picked

| Dataset | License (as stated) | Who | Images | Signers | Size / look | J, Z | No-login fetch? | Why not picked |
|---|---|---|---|---|---|---|---|---|
| **ASL-HG** (Mendeley `j4y5w2c8w9`) https://data.mendeley.com/datasets/j4y5w2c8w9 | `CC BY 4.0` | Pranto, Islam, Akbor, Ghosh, Alam, Chaki, Islam (Bangladesh Univ. of Business and Technology), 2025 | 36,000 (A-Z + 0-9) | 10 volunteers (stated) | Phone HD, indoor and outdoor; raw zip 877 MB, processed zip 383 MB | Yes (36 classes) | **No.** The file link returned a Cloudflare "Just a moment..." bot check (HTTP 403). Stopped there. | Best on paper (10 signers, real photos). Blocked by the bot check, and only offered as one big zip. |
| **Images of ASL Alphabet Gestures** (Mendeley `48dg9vhmyk`) https://data.mendeley.com/datasets/48dg9vhmyk | `CC BY 4.0` | Sowrow, Sarker, Prova, Huq (East West University), 2024 | 210,000 (A-Z, Del, Space) | 3 individuals (stated) | "Various angles against different backgrounds"; one 3.7 GB zip | Yes | Not tested. Same Mendeley file host as above, so probably the same bot check (UNVERIFIED). | One 3.7 GB zip, only 3 signers. |
| **ASL Alphabet Dataset**, Cabana 2025 (Mendeley `jdyksv2jhh`) and the 192x192 version `97yd3b5f5h` | `CC BY 4.0` | Elisa Cabana Garceran del Vall | UNVERIFIED (not stated in the description) | UNVERIFIED | 935 MB zip / 3.5 GB zip; 192x192 in the second | Static letters only (J, Z UNVERIFIED) | Same Mendeley host, UNVERIFIED | Big single zips, signer count not stated. |
| **ASLNow! fingerspelling** (HF `sid220/asl-now-fingerspelling`) https://huggingface.co/datasets/sid220/asl-now-fingerspelling | `license: mit` | sid220 (ASLNow! app) | 2,122 landmark files (no photos) | "multiple participants", number UNVERIFIED | 21 MediaPipe hand landmarks per JSON file, 3.3 MB total | Yes (J 93, Z 155 files) | Yes | Not photos, so it cannot test the camera and detection step. **Good candidate for fitting a tiny classifier later**, since it is already MediaPipe landmarks and MIT-licensed. |
| **Sign Language MNIST** (Kaggle; HF copies e.g. `Royi/AmericanSignLanguageMNIST` say `cc0-1.0`) | Kaggle original: UNVERIFIED (we did not open Kaggle, see note) | Kaggle user tecperson (UNVERIFIED) | about 34,600 | UNVERIFIED | 28x28 grayscale | No J, no Z | HF copies yes | Too small for hand tracking. MediaPipe cannot find landmarks in 28x28 images. |
| **ASL Alphabet** (Kaggle, grassknoted) | You said GPL-2.0. UNVERIFIED: we did not open Kaggle | Akash Nagaraj (UNVERIFIED) | about 87,000 (UNVERIFIED) | UNVERIFIED (widely said to be one person) | 200x200, one background (UNVERIFIED) | UNVERIFIED | HF copies have no matching license (e.g. `cornelismus/asl_signs` has no license and no card) | License not confirmed. Any copy we could fetch has a missing or different license. |
| **American Sign Languages 50x50** (Zenodo `7563598`) https://zenodo.org/records/7563598 | `cc-by-4.0` | Ishaat Rahman Dipu, 2023 | 28,600 | UNVERIFIED | 50x50 webcam crops, 50 MB zip | Yes | Yes | Too small for hand tracking. |
| **ASL dataset for semantic communications** (Zenodo `14635573`) https://zenodo.org/records/14635573 | `cc-by-4.0` | Kouvakis et al. (NANCY project), 2025 | UNVERIFIED | UNVERIFIED | Color-coded finger images, 393 MB zip | No J, no Z | Yes | Fingers are colored in, so the images are not normal photos. |

**Kaggle note:** Kaggle's Terms of Use (https://www.kaggle.com/terms, version June 22, 2025) forbid crawling or scraping "any page ... through use of manual or automated means". So no Kaggle page was opened with a tool. Every Kaggle fact above is UNVERIFIED.

**Roboflow note:** the original David Lee page shows 6 versions. v6 "raw" has 720 images, "No preprocessing", split 504/144/72. Getting it from Roboflow directly means signing in or using an API key (its download code needs `api_key`), so we used the Hugging Face copy instead. The copy has the same 720 images and the same split, but resized to 640x640.

## Motion signs (not downloaded)

- **Google Isolated Sign Language Recognition (Kaggle, PopSign, 250 signs, MediaPipe Holistic landmarks):** license and size are UNVERIFIED (Kaggle not opened, see note). No Hugging Face copy of the landmark files was found (searched: asl-signs, islr, popsign, isolated sign, gislr). The 250-sign list, from a copy of `sign_to_prediction_index_map.json` on GitHub (https://github.com/MrGeislinger/kaggle-asl-signs/blob/HEAD/data/sign_to_prediction_index_map.json; a second repo's copy was identical), includes `hello`, `thankyou` (one word), `yes`, `no` and `please`. It also includes `bye`. It is UNVERIFIED that this copy matches Kaggle's file byte for byte.
- **PopSign frames** (HF `sign/popsign-images`): `license: cc-by-4.0`, 256x256 frames rather than landmarks, about 90.8 GB. Too large.
- **DynASL-24** (Zenodo `21462002`) https://zenodo.org/records/21462002: `cc-by-4.0`, Farhan and Ait Madi, 2026. MediaPipe Holistic landmarks for 24 dynamic signs, including Hello, Thanks, Yes, No and Please; 150 sequences each; about 214 MB total. "Personally recorded", so the signer count is UNVERIFIED and probably one person. This is the best no-login landmark source for the motion signs.
