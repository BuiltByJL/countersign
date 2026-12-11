# Leakage check: were our PopSign test signers in the Kaggle reader's training data?

2026-12-11. Public sources only.

Second check: items 6 and 7's base facts (47 signers, recruited by DPAN, split 31 / 8 / 8 by signer, no names listed) were re-read in the NeurIPS paper PDF. The Kaggle pages (items 1 to 4) need JavaScript or a login and could not be re-opened, so they rest on the helper's reading alone. Both checks were done by Claude, so this is not an independent review.

## Bottom line

**Unknown, and overlap is a real possibility.** The Kaggle data and PopSign come from the same small group of Deaf signers recruited by the same nonprofit (DPAN). No public source says which of them went into Kaggle's training set. So our 93.3% may be inflated. Confidence that overlap exists: low to medium. Confidence that it is ruled out: none.

## What the public sources say

1. **Kaggle train set = 21 signers, about 100k clips, 250 signs, recruited by DPAN.** VERIFIED. Kaggle data card, competition overview: https://www.kaggle.com/competitions/asl-signs/overview . Train files: 94,479. VERIFIED: https://www.kaggle.com/competitions/asl-signs/data
2. **Kaggle hidden test set: about 40,000 clips.** VERIFIED (overview page, Evaluation section). A "rerun" copy of the test set (39.4k files) was published later. VERIFIED: https://www.kaggle.com/datasets/sohier/461054610546105 . Whether test signers differ from train signers: not stated on any page I could read. UNVERIFIED.
3. **The Kaggle data card's "Data Splits" field says "Not applicable."** VERIFIED (overview page). So Kaggle never published a signer split.
4. **The 1st-place model was trained "using all training data(competition data only)".** VERIFIED, winner's write-up: https://www.kaggle.com/competitions/asl-signs/writeups/hoyeol-sohn-1st-place-solution-1dcnn-combined-with . So no extra data. Its single model scored 0.88 on Kaggle's private test. VERIFIED (same page). I found no sign it was retrained on the hidden test set later. UNVERIFIED (absence of evidence only).
5. **The Hugging Face repo just repackages that Kaggle inference notebook.** VERIFIED: https://huggingface.co/sign/kaggle-asl-signs-1st-place . No training-data notes there.
6. **PopSign v1.0 = 47 Deaf signers, 210k+ videos, also recruited by DPAN. Split by signer: 31 train, 8 validation, 8 test.** VERIFIED, NeurIPS 2023 paper: https://proceedings.neurips.cc/paper_files/paper/2023/file/00dada608b8db212ea7d9d92b24c68de-Paper-Datasets_and_Benchmarks.pdf . The paper does not list which signers.
7. **PopSign's supplement says its data was converted "into the same format used for the Kaggle competition".** VERIFIED: https://papers.neurips.cc/paper_files/paper/2023/file/00dada608b8db212ea7d9d92b24c68de-Supplemental-Datasets_and_Benchmarks.pdf . It does not say the signers match.
8. **PopSign v2.1 page: 562 signs, 47 signers, collected Oct 2022 to Mar 2023.** VERIFIED: https://signdata.cc.gatech.edu/view/datasets/popsign_v2_1/index.html . No train/val/test signer list. A Georgia Tech thesis says v2 added 49 signers for 313 new signs. VERIFIED: https://repository.gatech.edu/entities/publication/3a60c65d-6b8a-4b01-9948-819d894faa77 . The two counts conflict. UNVERIFIED which is right.
9. **A third-party Kaggle mirror calls PopSign v1.0 the video source of the Kaggle landmarks.** Not from the authors, so UNVERIFIED: https://www.kaggle.com/datasets/mrgeislinger/popsign-asl-v1-0-game-test

## My inferences (all UNVERIFIED)

- Kaggle train (21) plus test (about 40k clips, roughly 9 signers) covers about 30 of PopSign's 47 signers. If PopSign's 8 test signers were picked without regard to Kaggle, several would land in Kaggle train.
- Our clip list (`eval/data/popsign/manifest.json`, a sample of the v2.1 test folder) has 10 signer ids. PopSign v1.0's test had 8. So v2.1's test split likely differs from v1.0's.
- 93.3% beats the model's own 0.88 on Kaggle's test. That fits leakage, or cleaner PopSign "game" clips.

## What stays unknown

- Which 21 signers are in Kaggle train, and whether Kaggle's test signers were new people.
- Which signers are in PopSign v2.1 test.
- Any map between Kaggle's numeric participant ids and PopSign's hashed ids. None is public.

## What would settle it

1. **Step B:** train our own reader on PopSign v2.1 train only, score it on v2.1 test. If it lands near 93%, the high score is real. If it lands far lower, the Kaggle model likely saw our test people.
2. Ask the PopSign team (contact listed on the dataset page) one question: are v2.1 test signers in the Kaggle ISLR train set?

## Sources

- https://www.kaggle.com/competitions/asl-signs/overview
- https://www.kaggle.com/competitions/asl-signs/data
- https://www.kaggle.com/datasets/sohier/461054610546105
- https://www.kaggle.com/competitions/asl-signs/writeups/hoyeol-sohn-1st-place-solution-1dcnn-combined-with
- https://huggingface.co/sign/kaggle-asl-signs-1st-place
- https://proceedings.neurips.cc/paper_files/paper/2023/file/00dada608b8db212ea7d9d92b24c68de-Paper-Datasets_and_Benchmarks.pdf
- https://papers.neurips.cc/paper_files/paper/2023/file/00dada608b8db212ea7d9d92b24c68de-Supplemental-Datasets_and_Benchmarks.pdf
- https://signdata.cc.gatech.edu/view/datasets/popsign_v2_1/index.html
- https://repository.gatech.edu/entities/publication/3a60c65d-6b8a-4b01-9948-819d894faa77
- https://www.kaggle.com/datasets/mrgeislinger/popsign-asl-v1-0-game-test
