# Counter-word file: where it came from

`model.onnx` is our own small sign reader for 39 counter words. Trained from scratch; no one else's model is inside it.

- Training data: **PopSign ASL v2.1, Georgia Tech**, https://signdata.cc.gatech.edu/ , license **CC BY 4.0**. Only the train part was used for training, and the val part to pick the setting. Changes made: the videos were turned into hand, arm and face points with MediaPipe; no video is in this repo.
- The choice of face and hand points follows the 2023 Kaggle "Isolated Sign Language Recognition" 1st-place code (Hoyeol Sohn, MIT).
- Input: 32 frames of 543 points. Output: one share per word, 39 words (the list is in `src/signs/counter-signs.js`).
- Run in the browser with ONNX Runtime Web 1.22.0 (Microsoft, MIT), loaded from jsDelivr.
- Size 3,612,819 bytes, sha256 `b06e392e108744d245ca93a99a423469599a9deb7acad9755fdb9141b77d7679`.

Limits: the people in the data mostly filmed themselves on phones. The reader has never seen a movement that is not one of its 39 words, so on its own it guesses too often; `src/signs/word-rule.js` sets the bar for believing it.
