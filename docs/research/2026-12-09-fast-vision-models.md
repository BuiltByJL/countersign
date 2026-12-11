# Fast vision models vs. purpose-built sign readers for CounterSign

Date: Dec 9, 2026. Research only. Nothing was installed or changed.
Every number below links to the page I opened. Anything I could not open or confirm says **UNVERIFIED**.

---

## 1. The short answer

- **Pick:** Keep Google MediaPipe for the hand points. Replace the hand-written rules with a **small trained classifier on those points**. A classifier is a small model that learns "these finger positions = letter B" from examples, instead of rules someone typed by hand. This is how the Google Kaggle sign-language contests were won.
- **Do not put a vision language model (VLM) in the live sign-reading path.** A VLM is an AI that looks at a picture and writes text about it. They are good at describing scenes. They are bad at reading signs today. The best one tested scored 24% on a 300-sign test. A trained sign model scored about 90% on the same test.
- **GUESS: the owner most likely meant Apple FastVLM.** "Fast VLM" is its actual name. It made news for being up to 85 times faster to start answering, and it has a live demo that runs in a web browser. It is a poor fit here for two reasons. First, its license allows research use only, not a public app. Second, no evidence shows it can read signs.

---

## 2. Which "new fast vision language model" did he mean?

Key terms:
- **Time to first token (TTFT):** how long the model takes to start answering. Lower is faster.
- **WebGPU:** a browser feature that lets a web page use the device's graphics chip. It lets AI models run inside Chrome or Edge with no server.
- **transformers.js / ONNX:** free tools and a file format for running AI models inside a web page.

| Model | Maker | Released | Size | Measured speed (source) | License | Where it runs |
|---|---|---|---|---|---|---|
| **FastVLM** (likely the one he meant, GUESS) | Apple | Paper Dec 17, 2024. CVPR 2025. Checkpoints and browser demo added Sep 22, 2025 ([Apple](https://machinelearning.apple.com/research/fast-vision-language-models)) | Smallest is "0.5B" (the model card says 0.8B parameters in total) ([HF card](https://huggingface.co/apple/FastVLM-0.5B)) | TTFT **166 ms** for the 0.5B model on 1024×1024 images, on a MacBook Pro M1 Max ([paper, Table 6](https://arxiv.org/html/2412.13303)). Apple says this is 85× faster than LLaVA-OneVision-0.5B. Browser speed: none published. One reviewer said the demo took "a couple of minutes" to load on an M2 Pro Mac ([9to5Mac](https://9to5mac.com/2025/09/01/you-can-try-apples-lightning-fast-video-captioning-model-right-from-your-browser/)) | **Apple Machine Learning Research Model License.** Research only. It excludes "product development or use in any commercial product or service" ([license text](https://raw.githubusercontent.com/apple/ml-fastvlm/main/LICENSE_MODEL)). **Not OK for a public app.** | Browser (WebGPU demo [apple/fastvlm-webgpu](https://huggingface.co/spaces/apple/fastvlm-webgpu), model [onnx-community/FastVLM-0.5B-ONNX](https://huggingface.co/onnx-community/FastVLM-0.5B-ONNX)), Mac/iPhone, PC through community llama.cpp/Ollama builds |
| **SmolVLM / SmolVLM2** | Hugging Face | SmolVLM 256M/500M: Jan 23, 2025 ([blog](https://huggingface.co/blog/smolervlm)). SmolVLM2: Feb 20, 2025 ([blog](https://huggingface.co/blog/smolvlm2)) | 256M, 500M, 2.2B | No official speed numbers found. A news site claims about 0.5 s per image in the browser: **UNVERIFIED**. The 500M video model needs 1.8 GB of GPU memory ([card](https://huggingface.co/HuggingFaceTB/SmolVLM2-500M-Video-Instruct)) | **Apache 2.0** for SmolVLM2 ([card](https://huggingface.co/HuggingFaceTB/SmolVLM2-500M-Video-Instruct)). OK for a free public app | Browser (WebGPU demos, ONNX files), PC through llama.cpp. A popular real-time webcam demo uses SmolVLM-500M with llama.cpp ([ngxson/smolvlm-realtime-webcam](https://github.com/ngxson/smolvlm-realtime-webcam)) |
| **Moondream 3.1** | Moondream (M87 Labs) | Jul 7, 2026 ([model page](https://moondream.ai/models/moondream_3-1_9B_A2B)) | 9B in total, 2B active at a time. Needs about 10 GB of graphics memory | No tokens-per-second figure on the model page | **Moondream Model License 1.0.** A narrow, single-purpose app is allowed. Open-ended public access needs a paid license ([license](https://moondream.ai/licenses/model/1.0)). The older Moondream 2 is Apache 2.0 ([card](https://huggingface.co/vikhyatk/moondream2)) | PC GPU or Moondream's cloud. No browser version mentioned |
| **Gemini Live** (Flash-class, cloud) | Google | Live models listed include gemini-4-live and gemini-3.1-flash-live-preview ([pricing](https://aistudio.google.com/docs/pricing)) | Not published | **Video input is capped at 1 frame per second** ([Firebase limits](https://firebase.google.com/docs/ai-logic/live-api/limits-and-specs), [Live API docs](https://aistudio.google.com/docs/live-api)). Video+audio sessions last about 2 minutes | Paid API. It has a free tier. Paid video input costs $1.00 per 1M tokens, or $0.002 per minute ([pricing](https://aistudio.google.com/docs/pricing)) | Google's servers only. Needs a Google account and key (Google recommends short-lived "ephemeral tokens" for apps). Fails the "no account, no key" rule |

Newer 2026 things I found:
- **Liquid AI LFM2.5-VL-1.6B.** It has an official webcam demo that runs in the browser ([card](https://huggingface.co/LiquidAI/LFM2.5-VL-1.6B)). The license is "LFM1.0". I did not read its terms, so whether it allows a free public app is **UNVERIFIED**. The card gives no speed numbers.
- **Gemma 4 E2B** (Google, released Mar 31, 2026 per the [Gemma releases page](https://gemma.ai/models/releases/)). There are browser builds of it ([onnx-community/gemma-4-E2B-it-ONNX](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX)). Search snippets say it is Apache 2.0 and that it ran at about 2 tokens per second on a 6 GB laptop GPU. I did not open those pages, so both claims are **UNVERIFIED**.

Why FastVLM is my GUESS: he said "new," "visual language model," "milliseconds," and "faster." FastVLM's name, its "85× faster" headline and its viral browser demo match all of those. Second guess: SmolVLM's real-time webcam demo. Third: Gemini Live. All three are **GUESSES**. He did not name it.

---

## 3. How do general VLMs actually do on sign language?

**Main evidence:** "Sign Language Recognition in the Age of LLMs" (Javorek et al., arXiv, Apr 13, 2026) ([paper](https://arxiv.org/html/2604.11225v1)). They tested VLMs with no sign training. They only gave instructions in a prompt (this is called "zero-shot"). The test set was **WLASL300**, which has 300 ASL word signs and 668 test videos. "Top-1" means the model's first answer was correct.

| Model | Top-1 accuracy | Time per video |
|---|---|---|
| Gemini-2.5-pro (64 frames) | **24.40%** | 12.65 s (cloud) |
| Gemini-2.5-pro, with all 300 words listed in the prompt | 32.28% | |
| GPT-5 (8 frames) | 15.57% | 57.47 s (cloud) |
| Gemini-2.0-flash | 2.65% | 2.22 s |
| Best open model: Qwen3-VL-30B-A3B | **1.35%** | 0.76 s on an NVIDIA H100 |
| GPT-5-nano | 1.20% | |
| **Trained sign model (DSLNet, state of the art)** | **89.97%** | |

What this means: the free models you could run yourself got about 1%. That is close to random guessing. Even the best paid cloud model was wrong about 3 times out of 4. It also took 10 to 60 seconds per sign.

Other evidence:
- An ACL 2026 paper, "Can Small Vision-Language Models Perform Sign Language Translation?", fine-tuned VLMs of 3B or smaller. Fine-tuning means extra training on sign videos. The abstract concludes that general-purpose VLMs have limits for this task ([ACL Anthology](https://aclanthology.org/2026.findings-acl.1609/)). The abstract has no numbers. I did not read the full PDF.
- **Fingerspelling:** I found **no** benchmark of VLMs on fingerspelled letters.
- Speed problem: Kaggle's data page says people fingerspell at about 57 words per minute ([Kaggle](https://www.kaggle.com/competitions/asl-fingerspelling/overview)). My own math: at about 5 letters per word, that is roughly 4 to 5 letters per second. Gemini Live sees 1 frame per second. It would miss most letters. This is my inference, not a measured result.

---

## 4. Purpose-built options for real-time sign reading

Key term: **landmarks.** These are the 21 dots per hand (plus body and face dots) that MediaPipe finds. CounterSign already uses them. A landmark model reads those dots, not the raw video. That makes it tiny and fast.

| Option | Speed | Accuracy on sign data | License | Where it runs |
|---|---|---|---|---|
| **MediaPipe Hand Landmarker** (what CounterSign uses now) | 17.12 ms on CPU, 12.27 ms on GPU, on a Pixel 6 ([Google](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)) | It only finds the dots. Accuracy depends on what reads them | Not stated on the page (**UNVERIFIED**). It is already in use | Browser (tasks-vision), Android, iOS, Python |
| **MediaPipe Gesture Recognizer** with a custom-trained classifier | 16.76 ms CPU / 20.87 ms GPU, Pixel 6 ([Google](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer)) | Built-in: 7 gestures, including ASL "I Love You." Custom: you train extra hand shapes from photos. No published ASL-letter accuracy. Google's how-to-train page now redirects, so the training steps (one folder of photos per letter plus a "none" folder) are **UNVERIFIED** from search snippets | Not stated | Browser, Android, iOS, Python. Works on **one frame at a time**, so it fits still letters. It does not fit motion signs |
| **Kaggle ISLR winner** (Google Isolated Sign Language Recognition, 250 signs, PopSign data) | The contest rule was under **100 ms per video** and under 40 MB ([Kaggle](https://www.kaggle.com/competitions/asl-signs/overview)). The model has about 1.85M parameters, which is tiny ([write-up](https://www.kaggle.com/competitions/asl-signs/writeups/hoyeol-sohn-1st-place-solution-1dcnn-combined-with)) | **0.893 accuracy** on the private leaderboard, 250 signs, 21 Deaf signers ([leaderboard](https://www.kaggle.com/competitions/asl-signs/leaderboard)) | Code: **MIT** ([GitHub](https://github.com/hoyso48/Google---Isolated-Sign-Language-Recognition-1st-place-solution)). Data: **CC-BY 4.0** ([Kaggle](https://www.kaggle.com/competitions/asl-signs/overview)). Both OK for a free app with credit | TensorFlow Lite on a phone. Running it in a browser would need conversion (for example to TensorFlow.js or ONNX). That step is **UNVERIFIED**, not tested |
| **Kaggle ASL Fingerspelling winner** (Christof Henkel and team) | Contest rule: under 40 MB, about 35 hours of test video in under 5 hours ([Kaggle](https://www.kaggle.com/competitions/asl-fingerspelling/overview)) | **0.836** on the leaderboard ("Darragh & Dieter") ([leaderboard](https://www.kaggle.com/competitions/asl-fingerspelling/leaderboard)). The score is 1 minus the share of letter errors, on whole phrases from over 100 Deaf signers | Code: **Apache 2.0** ([GitHub](https://github.com/ChristofHenkel/kaggle-asl-fingerspelling-1st-place-solution)). Data: CC-BY | TensorFlow Lite. Same browser conversion question as above |
| **SignGemma** (Google) | Unknown | Unknown | **Not released.** It is not on Google's Gemma releases list (newest entry Dec 1, 2026) ([releases](https://gemma.ai/models/releases/)). On Jan 6, 2026, Google staff wrote "We don't have a specific timeline to share right now." Users were still asking on Nov 10, 2026 ([forum](https://discuss.ai.google.dev/t/signgemma-release-date/113794)). License unknown | Not available |

One risk (my inference, not tested): the Kaggle data was made with an older MediaPipe (Holistic 0.9.0.1). CounterSign uses tasks-vision 0.10.14. The dot layouts may differ slightly, so a model trained on Kaggle data may need its inputs adjusted.

---

## 5. Best 3 options compared

| | **A. MediaPipe dots + small trained classifier** (Kaggle-winner style) | **B. MediaPipe Gesture Recognizer, custom-trained** | **C. Small VLM (SmolVLM-500M or FastVLM-0.5B)** |
|---|---|---|---|
| Speed | Dots: about 12–17 ms per frame (Pixel 6). Classifier: under 100 ms per sign (contest rule) | About 17–21 ms per frame (Pixel 6) | FastVLM: 166 ms just to start answering, on a strong Mac. Browser speed on a tablet: **UNVERIFIED**. Model download is about 0.5–1 GB |
| Accuracy on sign data | **89.3%** on 250 signs (Kaggle ISLR). **0.836** on fingerspelled phrases (Kaggle) | No published ASL number. Good for still letters only | Open VLMs: **about 1%** on 300 signs. Best cloud VLM: 24%. No fingerspelling data |
| License | MIT / Apache 2.0 code, CC-BY data | Google MediaPipe (license not checked) | SmolVLM2: Apache 2.0. FastVLM: **research only** |
| Where it runs | Browser, phone, tablet. Already the app's base | Browser, phone, tablet | Browser with WebGPU (Chrome/Edge), or a PC GPU |
| Cost | $0. No account | $0. No account | $0 if run locally. Gemini Live would need an account and key |

**Recommendation: Option A.** It is the only option with strong published sign-reading accuracy. It is also tiny, so it runs fast on a cheap tablet. It builds on what CounterSign already does, so nothing gets thrown away. Use B as a quick first step for the 16 still letters if A feels too big. Keep VLMs out of sign reading. A VLM could later do side jobs, like reading a product label, but that is a different feature.

**About the owner's idea:** what he probably heard of (FastVLM, GUESS) is fast at *describing pictures*. It is not trained to read signs. Its license also blocks use in a public app. "Fast" here means it starts answering in about 0.2 seconds on a strong Mac. CounterSign's current dot tracker already runs in about 0.015 seconds per frame on a phone.

---

## 6. If he wants to try a VLM on his Windows PC later

**NOT DONE. NEEDS THE OWNER'S YES.** It installs software and downloads about 0.55 GB.

I picked SmolVLM-500M instead of FastVLM for this test. SmolVLM has a free-use license (Apache 2.0) and a ready-made webcam demo. FastVLM's license limits it to research.

1. **Check the GPU.** Open Task Manager, then Performance, then GPU, and note the brand (NVIDIA, AMD or Intel).
2. **Get llama.cpp** (free software that runs AI models on your own computer). Download the Windows build from https://github.com/ggml-org/llama.cpp/releases. I could not see the file names. My understanding is: NVIDIA uses a "cuda" build, and AMD or Intel uses a "vulkan" build. **UNVERIFIED.** Unzip it to a folder.
3. **Start the model server.** Open a terminal in that folder and run this command. It comes from the demo's README ([ngxson/smolvlm-realtime-webcam](https://github.com/ngxson/smolvlm-realtime-webcam)) and the [llama.cpp multimodal docs](https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md):
   ```
   llama-server -hf ggml-org/SmolVLM-500M-Instruct-GGUF -ngl 99
   ```
   - `-hf` downloads the model from Hugging Face on the first run. Files: 437 MB model + 109 MB vision part (Q8_0), about **546 MB** in total ([file list](https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/tree/main)). Which version `-hf` picks by default is **UNVERIFIED**.
   - `-ngl 99` puts the work on the graphics card.
4. **Open the webcam demo.** Download `index.html` from the ngxson repo, open it in Chrome, and click Start. Change the instruction to something like "Which ASL letter is the hand showing? Answer with one letter."
5. **Test fairly.** Sign each of CounterSign's 16 letters 10 times. Write down how many it gets right and how long each answer takes. Do the same with the current CounterSign. Compare.
6. **Undo.** Close the terminal, then delete the llama.cpp folder and the downloaded model. Where the model cache is stored on Windows is **UNVERIFIED**.

What I expect, based on the 2026 paper: accuracy will be far below CounterSign's current rules. Treat this as a curiosity test, not an upgrade path.

---

## 7. What I could not confirm

- In-browser speed of FastVLM, SmolVLM or LFM2.5-VL on a tablet or phone. No published numbers found.
- LFM2.5-VL's "LFM1.0" license terms, and Gemma 4's license (not opened).
- MediaPipe model license, and the current Model Maker training guide (the page redirects now).
- Whether the Kaggle TFLite models convert cleanly to run in a browser.
- Any VLM result on fingerspelled letters. None found.
- SignGemma's official announcement page. I saw only news coverage and Google's forum.

---

## Sources (pages actually opened on Dec 9, 2026)

1. Apple, FastVLM research page: https://machinelearning.apple.com/research/fast-vision-language-models
2. FastVLM paper (arXiv 2412.13303, HTML): https://arxiv.org/html/2412.13303
3. FastVLM-0.5B model card: https://huggingface.co/apple/FastVLM-0.5B
4. FastVLM model license: https://raw.githubusercontent.com/apple/ml-fastvlm/main/LICENSE_MODEL
5. FastVLM ONNX (browser) card: https://huggingface.co/onnx-community/FastVLM-0.5B-ONNX
6. FastVLM WebGPU Space: https://huggingface.co/spaces/apple/fastvlm-webgpu
7. 9to5Mac on the FastVLM browser demo: https://9to5mac.com/2025/09/01/you-can-try-apples-lightning-fast-video-captioning-model-right-from-your-browser/
8. SmolVLM 256M/500M blog: https://huggingface.co/blog/smolervlm
9. SmolVLM2 blog: https://huggingface.co/blog/smolvlm2
10. SmolVLM2-500M card: https://huggingface.co/HuggingFaceTB/SmolVLM2-500M-Video-Instruct
11. SmolVLM real-time webcam demo: https://github.com/ngxson/smolvlm-realtime-webcam
12. SmolVLM-500M GGUF files: https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/tree/main
13. llama.cpp multimodal docs: https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md
14. llama.cpp releases: https://github.com/ggml-org/llama.cpp/releases/latest
15. Moondream 3.1 model page: https://moondream.ai/models/moondream_3-1_9B_A2B
16. Moondream Model License 1.0: https://moondream.ai/licenses/model/1.0
17. Moondream 2 card: https://huggingface.co/vikhyatk/moondream2
18. LFM2.5-VL-1.6B card: https://huggingface.co/LiquidAI/LFM2.5-VL-1.6B
19. Gemini Live limits (Firebase): https://firebase.google.com/docs/ai-logic/live-api/limits-and-specs
20. Gemini Live API docs: https://aistudio.google.com/docs/live-api
21. Gemini API pricing: https://aistudio.google.com/docs/pricing
22. Gemma releases list: https://gemma.ai/models/releases/
23. Sign Language Recognition in the Age of LLMs (arXiv 2604.11225): https://arxiv.org/html/2604.11225v1
24. Small VLMs for sign translation (ACL Findings 2026): https://aclanthology.org/2026.findings-acl.1609/
25. MediaPipe Hand Landmarker: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker
26. MediaPipe Gesture Recognizer: https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer
27. Kaggle ISLR overview: https://www.kaggle.com/competitions/asl-signs/overview
28. Kaggle ISLR leaderboard: https://www.kaggle.com/competitions/asl-signs/leaderboard
29. Kaggle ISLR 1st-place write-up: https://www.kaggle.com/competitions/asl-signs/writeups/hoyeol-sohn-1st-place-solution-1dcnn-combined-with
30. ISLR 1st-place code: https://github.com/hoyso48/Google---Isolated-Sign-Language-Recognition-1st-place-solution
31. Kaggle Fingerspelling overview: https://www.kaggle.com/competitions/asl-fingerspelling/overview
32. Kaggle Fingerspelling leaderboard: https://www.kaggle.com/competitions/asl-fingerspelling/leaderboard
33. Fingerspelling 1st-place code: https://github.com/ChristofHenkel/kaggle-asl-fingerspelling-1st-place-solution
34. SignGemma release-date forum thread: https://discuss.ai.google.dev/t/signgemma-release-date/113794

Seen only in search results, not opened (treat as **UNVERIFIED**): SignGemma news coverage (e.g. https://multilingual.com/google-signgemma-on-device-asl-translation/), Gemma 4 Apache 2.0 blog (https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html), Gemma 4 browser speed (dev.to), SmolVLM 0.5 s claim (aibase.com).
