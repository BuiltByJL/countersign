# How CounterSign compares to what others have built (research draft)

Date: Dec 9, 2026. Read-only web research for the README section "How this compares to what others have built".

Rules used here:
- Every claim has the URL that was actually opened. The numbered Sources list is at the end.
- "UNVERIFIED" means I could not open or confirm it.
- "not stated" means the source I opened did not say.
- GitHub numbers (stars, last commit) come from the GitHub API on Dec 9, 2026. They will change.
- Search tools used: WebSearch, WebFetch, Scrapling, GitHub CLI. Firecrawl was not used. No CAPTCHA or bot block was hit.
- One site failed: signall.us did not resolve on Dec 9, 2026 (DNS error). SignAll's current status is UNVERIFIED.

---

## 0. One thing to check in our own repo first

The README pitch says "no server" and "video never leaves the device". But the repo has `server/server.mjs`. Its header says it is optional and has a `POST /api/recognize` route that sends a camera frame to a vision model on another machine. That route is off unless `COUNTERSIGN_MODEL_URL` is set.

So the honest wording is: **"By default, video never leaves the device. An optional self-hosted server mode can send frames to a model you run."** Also check how "text from your own phone via QR" works. If it uses a relay, the "no server" line needs a footnote.

---

## 1. Comparable things

### 1a. Commercial and funded sign-language AI (2021-2026)

**Google DeepMind SL2T (Gboard and Live Transcribe, Pixel 11)** [1][2][3]
- What: reads ASL from the front camera and turns it into English text. Works as a keyboard (Gboard) and inside Live Transcribe for conversations.
- Availability: Pixel 11 only. Announced Aug 12, 2026. Keyboard must be set to English (US) or English (Canada). More devices and sign languages are promised, with no date.
- Price: no added cost (you need a Pixel 11).
- Accuracy: 70 BLEURT, zero-shot, on the FLEURS-ASL (sd-test) benchmark. BLEURT is a score for how close machine text is to a human translation. It is not a percent-correct number.
- Cloud: hybrid. MediaPipe Holistic runs on the phone and finds body points. Only those point coordinates go to Google's servers. The video itself stays on the phone.
- Known limits Google lists: rare signs, fast fingerspelling, left-handed and one-handed signers, and text appearing when nobody is signing. The help page says it "should not be used for emergency situations" and not for medical or legal use.
- Deaf involvement: led from the start by a Deaf Googler. It has an advisory committee of Deaf organizations. A news report names NAD, WFD, DPAN and RIT/NTID as members [3].
- Note: **SignGemma**, the open model Google announced in May 2025, has not shipped as open weights. A Google forum thread asking for access exists [4]. A news report from Aug 2026 says an open release is still being discussed, with no date [3].

**Sign-Speak (US startup)** [5]
- What: real-time ASL to spoken or written English, and English to ASL.
- Availability: app with a camera interface on phone, tablet or computer. Needs internet or cellular data. A Syracuse University pilot made it free to campus until Dec 16, 2025.
- Price: not stated outside the pilot.
- Accuracy: none published (none found).
- Cloud: needs a connection. Where processing runs is not stated.
- Deaf involvement: described as Deaf-owned and built with the Deaf community [5].

**Signapse (UK)** [6][7]
- What: English text into sign language video (BSL, ASL, DGS). It does not read signing. It is the opposite direction from CounterSign's camera.
- Availability: business service. Used for UK train announcements and US airports, per its own page.
- Price: SignStream lists $2.00 per minute (up to 200 minutes), down to $1.50 per minute (up to 4,000 minutes), billed monthly [7].
- Accuracy: none published. The page makes a speed claim only (within 2 seconds).
- Cloud: hosted service. Exact processing location not stated.

**Hand Talk (Brazil)** [8][9]
- What: text or voice into sign language, shown by 3D avatars (Hugo and Maya). Libras, ASL and BSL. It does not read signing.
- Availability: public iPhone and Android app.
- Price: free to download. Premium is $4.99 a month or $44.99 a year [9].
- Accuracy: none published. The app store page says it is trained on 38,000+ words checked by specialists [9].
- Deaf involvement: learning content made by deaf educators, linguists and CODAs (hearing children of Deaf adults) [8].

**NVIDIA "Signs" (with the American Society for Deaf Children)** [10][11]
- What: a website for learning ASL. A 3D avatar shows signs. A webcam tool gives feedback on your signing. 100 signs at launch (Feb 2025). Goal: 1,000 signs and 400,000 video clips.
- Price: free, per the PC Gamer headline [11].
- Cloud or browser: not stated.
- Limits NVIDIA states: hands and fingers only. Facial expressions and head movement are not tracked yet. Regional variants and slang are not covered yet.
- Deaf involvement: built with the American Society for Deaf Children. Signs are checked by fluent ASL users and interpreters.

**SLAIT (Germany)** [12][13]
- What it was (2021): webcam sign recognition, about 200 ASL signs, 92% accurate on an academic video dataset. Ran offline on an ordinary phone or computer.
- What happened (2023): it stopped trying to translate and became an ASL tutoring app (SLAIT School). Its CEO said there was not enough data for full translation.
- Why this matters for us: **CounterSign is not the first webcam, on-device sign reader.** SLAIT did it in 2021 with a bigger vocabulary.

**Kara Technologies (New Zealand)** [14]
- What: text into New Zealand Sign Language with lifelike avatars, built from motion-capture of 10,000+ signs. Auckland Transport signed on for live updates. Nearly finished, not yet live, as of May 2026. It does not read signing.
- Accuracy: none published.
- Deaf involvement: three rounds of Deaf community consultation. Says it is meant to complement interpreters, not replace them.

**SignAll (Hungary)**: UNVERIFIED. Its website did not resolve on Dec 9, 2026. I found no 2024-2026 primary source. Leave it out of the README.

### 1b. Open-source GitHub projects

Numbers from the GitHub API on Dec 9, 2026.

| Repo | Stars | Last commit | Reads what | Tech | License | Accuracy reported | Tests |
|---|---|---|---|---|---|---|---|
| [sign/translate](https://github.com/sign/translate) (now "Rylo Translate") | 801 | Aug 11, 2026 | Spoken to signed (avatar or skeleton) and signed to spoken. The sign-to-text code exists in `src/app/pages/translate/signed-to-spoken`. How well it works: UNVERIFIED | Browser web app (Angular, TypeScript) | Two-tier: free for individuals, non-profits and schools. For-profit businesses need a paid license. README badge says CC BY-NC-SA 4.0. **Not a standard open-source license.** | None in README | Yes: 64 test files, CI badge, coverage badge |
| [harshbg/Sign-Language-Interpreter-using-Deep-Learning](https://github.com/harshbg/Sign-Language-Interpreter-using-Deep-Learning) | 779 | Sep 9, 2025 (README edit) | 44 ASL characters (letters, numbers, a few gestures) | Python, OpenCV, Keras. Desktop | MIT | ">95%" on its own recorded gestures. No outside test set | No test files found |
| [nicknochnack/ActionDetectionforSignLanguage](https://github.com/nicknochnack/ActionDetectionforSignLanguage) | 506 | Jun 19, 2021 | 3 signs: hello, thanks, I love you | Python notebook, MediaPipe Holistic, LSTM. Desktop | None listed | Notebook prints 1.0 on a 5% split of the author's own recordings | No |
| [BelalC/sign2text](https://github.com/BelalC/sign2text) | 164 | Jul 6, 2026 | 26 fingerspelled letters | Python, Keras, OpenCV. Desktop | None listed | Uses validation accuracy during training. No headline number in README | 1 test script (`experiments/hand_detection/test_crop.py`) |
| [ChristofHenkel/kaggle-asl-fingerspelling-1st-place-solution](https://github.com/ChristofHenkel/kaggle-asl-fingerspelling-1st-place-solution) | 179 | Aug 31, 2023 | Continuous fingerspelled phrases (Google Kaggle contest data) | Python, PyTorch, MediaPipe landmarks. Exports to TF-Lite. Research code, not an app | Apache-2.0 | Won 1st place. Final score not stated in README | No |
| [syauqy/handsign-tensorflow](https://github.com/syauqy/handsign-tensorflow) | 95 | Apr 2, 2022 | ASL alphabet hand poses (rule-based finger positions via Fingerpose) | **Browser** (TensorFlow.js Handpose, Next.js). Live demo on Vercel | BSD-2-Clause | None | No |

Pattern: most popular repos are Python desktop demos trained on the author's own hand. Few report accuracy on people they did not train on. The one serious browser app (sign/translate) is not free for for-profit stores.

### 1c. Counter and customer-service tools that do not read signing

- **Google Live Transcribe & Sound Notifications** (Android 12+): live captions in 80+ languages and dialects. Lets the Deaf person type back. Made with Gallaudet and RIT/NTID. Price not stated on the listing [15]. On Pixel 11 it now also takes ASL via SL2T [1].
- **Ava**: live caption app. Free plan: unlimited basic captions, sessions up to 40 minutes. Community plan: $14.99 a month or $119.99 a year (in-app prices) [16].
- **Aira ASL**: one tap connects to a human ASL interpreter over video. Launched Oct 2024 as a pilot at Minneapolis-Saint Paul airport, with a Deaf-owned interpreting partner. Works only inside partner locations at first. Cost to the user not stated in the announcement [17].
- **Video Remote Interpreting (VRI)**: a human interpreter on a video screen. Example public price: the State of Illinois lists VRI with sign language at $2.08 per minute [18].
- **Cardzilla / big-text apps**: UNVERIFIED. I did not open a source for these.

---

## 2. Known problems with reading sign language from video (sourced)

1. **New signers drop accuracy.** A 2026 study held out 6 of 36 signers. Accuracy fell from 96.37% to 85.18% [19]. (Bangla Sign Language, but the effect is general.)
2. **Studio data does not match real rooms.** Most benchmark videos are filmed in studios with plain backgrounds. Top models failed to recognize signs well when backgrounds changed [20].
3. **Fingerspelling is still hard, even with huge data.** Google's FSboard paper used 147 Deaf signers and 3 million+ characters. Its baseline still had an 11.1% character error rate [21]. The paper says fingerspelling is only a small part of full translation [21]. Google lists fast fingerspelling as an SL2T error source [2].
4. **Missing face and grammar.** NVIDIA Signs does not yet read facial expressions or head movement, which carry meaning in ASL [10]. Missing ASL grammar features was a top concern (91%) of Deaf survey takers [22].
5. **Not enough data.** SLAIT gave up on translation in 2023 for lack of data [13].
6. **Deaf-led research says the field has a bias problem.** A review of 101 papers by an all-Deaf team found unrepresentative datasets, weak linguistic grounding, and little Deaf input [23].
7. **WFD and WASLI caution against avatars replacing human signers.** Most worried about live, complex or high-stakes content. They accept avatars for pre-recorded, static customer info, like hotels or train stations, if Deaf people advised. They note avatars are one-way only [24]. (This is from 2018. I found no newer joint statement.)
8. **Deaf people do see a use in stores, and privacy matters.** In a 2023 ACM ASSETS survey of 32 Deaf and hard-of-hearing ASL users, visiting a business got the highest willingness rating for automatic translation. Self-service kiosks had among the lowest accuracy expectations. Data privacy was a concern for 91% [22]. A 2025 global survey adds worries about bad translations and hearing-led research. It calls for Deaf-led design [25]. A 2025 paper warns against framing AI as a substitute for interpreters [26].

NAD position on AI sign recognition: UNVERIFIED. I found no NAD statement on it. A Gallaudet Linguistics statement exists, but its page returned 403, so it is not cited.

---

## 3. Draft comparison table

"not stated" = the source did not say. "n/a" = does not apply.

| | Runs where | Cost | Account needed | What it reads | Video leaves device? | Published accuracy | Open source? |
|---|---|---|---|---|---|---|---|
| **CounterSign** | Browser (one web page) | Free | No | Staff speech (captions). Customer taps, typing, phone text via QR, fingerspelled letters and a few signs | No by default. Optional self-hosted server mode can send frames (see section 0) | TO BE MEASURED | Yes |
| Google SL2T (Gboard / Live Transcribe) [1][2] | Android app on Pixel 11. Points processed on Google servers | No added cost (Pixel 11 needed) | not stated | ASL to English text | No. Only body-point coordinates are sent | 70 BLEURT, FLEURS-ASL sd-test, zero-shot | No (SignGemma open weights not released [3]) |
| Sign-Speak [5] | App on phone, tablet or computer. Needs internet | not stated (free in a 2025 campus pilot) | not stated | ASL to English and back | not stated | none published | not stated |
| Signapse [6][7] | Hosted service | $1.50 to $2.00 per minute (SignStream) | not stated | English text (makes sign video). Does not read signing | n/a | none published | not stated |
| Hand Talk [8][9] | iPhone and Android app | Free. Premium $4.99/mo or $44.99/yr | not stated | Text or voice (makes avatar signing). Does not read signing | n/a | none published | not stated |
| NVIDIA Signs [10][11] | Website | Free | not stated | Learner's webcam signing, 100 signs at launch (for practice feedback) | not stated | none published | not stated |
| sign/translate (Rylo Translate) [27][28] | Browser web app. Some features use remote servers | Free for individuals, non-profits, schools. Paid license for businesses | not stated | Spoken to signed and signed to spoken | Policy says local when possible, remote when needed | none published | Source-available, non-commercial license (not OSI open source) |
| syauqy/handsign-tensorflow [29] | Browser (TensorFlow.js) | Free | No (public demo) | ASL alphabet hand poses | not stated | none published | Yes, BSD-2-Clause |
| Aira ASL [17] | Phone app, live human interpreter | Free at partner sites. Otherwise not stated | not stated | Everything (a human watches) | Yes, by design (live video call) | n/a (human) | not stated |

---

## 4. Honest summary

### What CounterSign genuinely does differently (supported by sources)

- **It is built for one place: the store counter.** That is the setting Deaf survey takers were most willing to use automatic translation in [22]. Most others are general translators, learning tools, or one-way announcement avatars [6][8][10][14].
- **The camera part runs fully in the browser by default, with no server.** Google's SL2T keeps video on the phone too, but it sends body points to Google's servers [1][2]. Sign-Speak needs a connection [5]. 91% of Deaf survey takers named data privacy as a concern [22].
- **It does not depend on sign recognition alone.** Captions, tap phrases, typing, and texting from the customer's own phone work even when the camera fails. This answers the known limits: new signers [19], real backgrounds [20], fingerspelling errors [21][2], and missing face grammar [10].
- **It is free, needs no account, and runs on any device with a browser.** SL2T needs a Pixel 11 [2]. Hand Talk's premium tier and Signapse are paid [9][7]. A human VRI call costs money per minute [18].
- **It is truly open source for businesses too, and the README can publish its own accuracy test.** The leading open browser app needs a paid license for for-profit use [27]. Most popular GitHub demos report no accuracy on unseen signers (section 1b). (Check that our LICENSE file allows commercial use before saying this.)

### Where others are clearly ahead

- **Google SL2T reads real ASL sentences, not just letters and a few signs.** It is trained on 100,000+ hours of signing and has a published benchmark score [1]. CounterSign cannot match this.
- **Human interpreters (Aira ASL, VRI) are still the gold standard** for anything complex or high-stakes [17][18][24]. Google itself says its tool is not for emergency, medical or legal use [2].
- **Others had deeper Deaf involvement.** Google has a Deaf-led team and an advisory committee [1][3]. Sign-Speak is Deaf-owned [5]. Kara did three rounds of community consultation [14]. CounterSign has none on record yet. Deaf-led research says this matters a lot [23][25].

---

## Sources (all opened Dec 9, 2026 unless marked)

1. Google DeepMind, "Putting sign language AI into users' hands", Aug 12, 2026. https://deepmind.google/blog/putting-sign-language-ai-into-users-hands/
2. Gboard Help, "Use sign-to-text to translate ASL into English text in real time". https://support.google.com/gboard/answer/17468449
3. GCN, "Google DeepMind's SL2T model brings real-time ASL sign-to-text input to Pixel 11", Aug 24, 2026. https://gcn.com/sign-to-text-google-deepmind-sl2t/21063/
4. Google AI Developers Forum, "How to get access to SignGemma?" (seen in search results only; not opened: UNVERIFIED). https://discuss.ai.google.dev/t/how-to-get-access-to-signgemma/106766
5. Syracuse University News, "University Piloting AI-Powered ASL Interpreting Service Sign-Speak", Nov 12, 2025. https://news.syr.edu/2025/11/12/university-piloting-ai-powered-asl-interpreting-service-sign-speak/
6. Signapse, transport translations page. https://signapse.ai/transport-translations
7. Signapse, SignStream pricing. https://www.signapse.ai/signstream-pricing
8. Hand Talk, app page. https://www.handtalk.me/en/app
9. Apple App Store, Hand Talk listing. https://apps.apple.com/us/app/hand-talk-learn-sign-language/id659816995
10. NVIDIA Blog, "It's a Sign: AI Platform for Teaching American Sign Language...", Feb 20, 2025. https://blogs.nvidia.com/blog/ai-sign-language/
11. PC Gamer, NVIDIA free ASL platform article (headline only loaded). https://www.pcgamer.com/software/ai/nvidia-has-built-a-free-ai-led-platform-to-help-teach-america-sign-language-with-400-000-video-clips-representing-1-000-signed-words-so-far/
12. TechCrunch, "SLAIT's real-time sign language translation...", Apr 26, 2021. https://techcrunch.com/2021/04/26/slaits-real-time-sign-language-translation-promises-more-accessible-online-communication/
13. TechCrunch, "SLAIT pivots from translating sign language to AI-powered interactive lessons", May 11, 2023. https://techcrunch.com/2023/05/11/slait-pivots-from-translating-sign-language-to-ai-powered-interactive-lessons/
14. 1News (NZ), "AI avatars to deliver real-time NZ sign language translations", May 8, 2026. https://www.1news.co.nz/2026/05/08/ai-avatars-to-deliver-real-time-nz-sign-language-translations/
15. Google Play, Live Transcribe & Sound Notifications listing. https://play.google.com/store/apps/details?id=com.google.audio.hearing.visualization.accessibility.scribe&hl=en_US
16. Apple App Store, Ava listing. https://apps.apple.com/us/app/ava-transcribe-voice-to-text/id1030067058
17. Aira, "Introducing Aira ASL for the Deaf Community: First Pilot", Oct 25, 2024. https://aira.io/introducing-aira-asl-for-the-deaf-community-first-pilot
18. Illinois Dept. of Innovation & Technology, Language Interpretation service rates. https://doit.illinois.gov/services/catalog/telecom/service.language-interpretation.html
19. Ahmed & Syfullah, "Toward Deployable Bangla Sign Language Recognition...", arXiv 2608.06252, Aug 2026. https://arxiv.org/abs/2608.06252
20. Jang et al., "Signing Outside the Studio: Benchmarking Background Robustness for Continuous Sign Language Recognition", arXiv 2211.00448, 2022. https://arxiv.org/abs/2211.00448
21. Georg et al., "FSboard: Over 3 million characters of ASL fingerspelling collected via smartphones", arXiv 2407.15806 (CVPR 2025). https://arxiv.org/abs/2407.15806
22. Tran, Ladner & Bragg, "U.S. Deaf Community Perspectives on Automatic Sign Language Translation", ACM ASSETS '23. https://www.microsoft.com/en-us/research/uploads/prod/2023/10/Automatic_Sign_Language_Translation_Perspectives.pdf
23. Desai et al., "Systemic Biases in Sign Language AI Research: A Deaf-Led Call to Reevaluate Research Agendas", arXiv 2403.02563, 2024. https://arxiv.org/abs/2403.02563
24. WFD and WASLI, "Statement on Use of Signing Avatars", Mar 14, 2018 (updated Apr 14, 2018). https://wfdeaf.org/wp-content/uploads/WFD-and-WASLI-Statement-on-Avatar-FINAL-14032018-Updated-14042018.pdf
25. Atwell et al., "Nothing about us without us: Perspectives of Global Deaf and Hard-of-hearing Community Members on Sign Language Technologies", arXiv 2512.08839, Dec 2025. https://arxiv.org/abs/2512.08839
26. De Meulder, "Deaf in AI: AI language technologies and the erosion of linguistic rights", arXiv 2505.02519, 2025. https://arxiv.org/abs/2505.02519
27. sign/translate, LICENSE.md and README (via GitHub API). https://github.com/sign/translate
28. sign/translate, PRIVACY.md (last updated Oct 21, 2025). https://github.com/sign/translate/blob/master/PRIVACY.md
29. syauqy/handsign-tensorflow README. https://github.com/syauqy/handsign-tensorflow
30. Other GitHub repos in section 1b: links in the table. Data via GitHub API, Dec 9, 2026.

Not cited (could not open or confirm): SignAll current status (site down), Gallaudet Linguistics AI statement (403 error), NAD position on AI (none found), Cardzilla (not checked), Sign-Speak price, Lenovo sign-language products (not checked).
