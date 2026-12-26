<p align="center"><img src="logo-wordmark.svg" width="360" alt="Countersign"></p>

<p align="center"><b>Live captions and counter texting for Deaf customers.</b> Free, no account, one web page.</p>

**Countersign is a prototype web app that helps a deaf customer and hearing staff talk at a counter when no interpreter is there:** a deli, a restaurant, a pharmacy, a corner store, a front desk, anywhere someone needs to be understood.

Set a tablet on the counter. Staff speak and their words appear as large captions. The customer taps a phrase, types, or texts from their own phone by scanning a QR code. Captions can show in English, Spanish or Chinese.

> **Status: early version.** Try typing or tapping a phrase. Speech captions depend on browser support and microphone access. Phone chat requires a working connection. The experimental camera reader tries to recognize fingerspelled letters and 39 isolated words. It has not been tested with Deaf signers. On our own small photo test the letter reader was right 72.7% of the time ([details below](#measured)). It can miss or misread signs. Customers can tap or type instead.

## Town office and school front office (added Dec 22, 2026)
Add `?place=office` to the link. It is the same app set up for a town clerk's window or a school front office. The shop version stays the default.

- **Office phrases** on both sides ("Please fill out this form", "Do you have photo ID?", "Please go to Window 2", "I need a sign language interpreter"), and "Resident" in place of "Customer".
- **Leads with captions, typing and texting** from the resident's own phone. Sign reading is behind the "Sign reading (experimental)" button.
- **Large text.** Long captions shrink to fit or scroll. On a narrow screen with enlarged type, the opening instructions and typing controls can stack and scroll.
- **It stays light** even when the device is set to dark. Everything else about the look is the same on every page (see [The look](#the-look)).
- **Interpreter mentions.** A mention can be a refusal. Staff see a reminder to check what the resident wants and follow their office’s procedure if requested. The app does not book interpreters.
- **Try the demo:** four steps where one person plays both sides of a short talk with made-up people. The demo simulates speech and phone messages. Its last button opens the real resident typing box without sending a message.
- **Screenshots:** [docs/screens/](docs/screens/).

## The look
The screen is the counter. Staff are on the left in green, the customer is on the right in yellow. The big panel in the middle takes the color of whoever spoke and points at their side, and "Your turn" shows beside the person who answers next. Words always say the same thing as the colors. On a phone or a narrow tablet one side shows at a time, picked right under the panel. The shop, the office, the customer's phone, sign reading and the demo all use it (changed Dec 24, 2026).

It is a prototype. No Deaf person has tested it. It does not replace an interpreter. Nobody has checked the Spanish or Chinese wording. Claude, an AI, wrote most of the code.

<p align="center"><img src="demo.gif" width="720" alt="Countersign demo: the customer asks a price, staff tap a price phrase and type the amount, the customer types a reply, and each line fills the big panel in that person's color with the earlier lines above it"></p>

<p align="center"><img src="screenshot.png" width="720" alt="The counter on a laptop-size screen: two earlier lines with names above the large current caption, Staff says: One moment, please, and Your turn beside Customer"> <img src="screenshot-phone.png" width="240" alt="The same conversation at phone width"></p>

## Free, always
Countersign is free. No account, no ads, no paid version. Being understood at a counter shouldn't cost anything, for the customer or for the business. The whole app is one web page: open it and it works.

## What it does
| Feature | How it works |
|---|---|
| **Live captions** | Staff tap "Start live captions" and talk. The browser's speech recognition shows the words in big letters. Staff can speak English or Mandarin (switch "Speaks English / 说中文"). Needs a browser with speech recognition and microphone permission; some browsers also need internet. |
| **Text from a phone** | The tablet shows a QR code. The customer scans it with their phone camera and gets a simple texting screen. What they type shows up big on the tablet, and what staff say (captions, replies and notes) shows up on their phone. No app to install, nothing to hand back and forth. |
| **Quick phrases** | Customer buttons like "How much is this?" and "Do you have…". Staff replies like "Over there" and "Cash or card?". |
| **Typing** | Either person can type. The message shows in big letters. |
| **English / Español / 中文** | Pick a language and the speaker label switches to it, with a translation under each message. Built-in phrases and common words have fixed translations; other text uses the browser's on-device translator where it has one, marked as the browser's work that nobody has checked. If the browser needs a download first, a button offers it and nothing starts by itself. With no translation after 3 seconds, the screen says so in that language and the English stays big. With Spanish or Chinese picked, the customer's phrase buttons and their phone show it too. A finished phrase like "The fee is $12" or "Please come back on Monday" has a set line; words the page doesn't know stay in quotation marks as typed. Nobody has checked any of this wording, and the page says so wherever it shows. |
| **Live tracking** | Google MediaPipe draws both hands, arms and shoulders, and face and eyes on the camera feed. The readout shows raw tracking measurements. Each layer can be turned off. The sign reader has three settings, under More. **Trained on photos** (the default, called the "fitted reader" below) reads 24 fingerspelled letters (all but J and Z, which are movements) by matching the hand to 352 saved example shapes. **Built-in rules** reads 16 letters (A B C D E F I L O R S U V W X Y) with hand-written rules. **Remote reader** is optional and off unless you run the back end with your own vision model. All three also read two held shapes (I love you and Open hand) and five motion signs (hello, thank you, yes, no, and please). A photo or a video file can be used in place of the live camera. Successive letters join into one word with a pause of less than 1.5 seconds between them. Motion signs appear as whole words and take priority when recognized. Hello and thank you use face tracking, and please uses shoulder tracking. |
| **Teach-a-sign experiment** | Type a word, wait for the countdown, then hold a hand shape for about 2.5 seconds. When it sees that shape again, the word appears as a caption. New shapes last until manual or automatic Clear or reload and take priority over built-in letters and held shapes. The experiment learns held shapes only. |
| **Read aloud** | Reads the customer's messages out loud for staff. Off until someone turns it on under Sound and help, so private words aren't spoken at a public counter. |
| **Notes** | A side notepad for anything that needs more room, like an order, an address or a price list. "Show on caption" displays the note and sends it to the connected phone. "Clear draft" only empties the notepad. Use Clear to end the visit. |
| **Conversation log** | Every message with the time it was shown, newest first. |
| **Captions first** | The hearing person does the work. Captions, staff typing and the phone link come first, and the customer gets four buttons: "Type on my phone", "Type here", "Write on paper", "Talk, I'll read captions". Each shows the choice to staff. Staff start captions after reading the microphone notice. Sign reading sits in its own band behind the "Sign reading (experimental)" button, and hiding it stops the camera. The shop opens with it showing and remembers if you close it until Clear; `?layout=captions` and `?layout=classic` open the page with it closed or open. If live captions can't run, the reason and a "Type instead" button show right under the captions button, and a phone code that takes over 10 seconds says so and suggests typing or paper meanwhile. The button wording is a draft until a Deaf adviser has seen it. If you already use an app like Live Transcribe and it works for you, keep using it. |
| **Between customers (added Dec 11)** | Each new caption gets a steady outline for 2 seconds, so a glance shows something new arrived (no sound, no flashing). After 5 quiet minutes the screen clears itself for the next customer's privacy and says so; a switch under Sound and help turns this off. The screen stays on while the page is open, where the browser allows it. |
| **Flip, text size, clear** | Flip turns the caption upside down for the person across the counter. "Smaller text" and "Bigger text" change the size. Clear switches read-aloud off, empties the words, the log, the notes and the typing boxes, stops live captions and the camera, turns a flipped or resized caption back, goes back to English, and ends the phone chat. The phone clears its chat and draft when the visit ends, the connection is lost or the page is put away. An offline or powered-off phone, closed page or older copy may miss Clear. While a phone is connected, the Clear button says it ends the chat. The confirmation warns that messages may remain on the phone. |
| **Fingerspelling help** | A link to Lifeprint's free fingerspelling lessons. |

## Whole sentences, and J and Z (added Dec 9)
- **Whole sentence at once.** The caption builds while the customer signs. After a pause or a tap on Done, the app logs one line in this conversation. It speaks only when read-aloud is enabled and available. Done and Undo word buttons sit by the camera. Word by word is still there under More. The app keeps guesses in order. It can miss or misread signs and cannot translate ASL grammar into English.
- **J and Z.** These two letters are movements. **J (changed Dec 13):** the app now looks for the wrist turning over while the pinky stays up, which is how fluent signers make it. On saved webcam tracking points of fluent signers it finds J in 53 of 57 clips (the old rule, which looked for a drawn hook: 1 of 57). The rule was written after looking at three of those clips, and there was no untouched set left to check it on, so expect less from a new person. It also sees a J in 27 of 360 clips of other signs, 160 of which were picked because many use the pinky. **Z** is still tested only on made-up tracking points. Known weak spot: a hand waving around fast in the I shape can still trigger a false J (63 of 300 made-up fast-wander paths on our test bench, down from 89).
- **Double letters (added Dec 11).** The LL in HELLO: hold the letter, slide the hand a little to the side, hold it again, and the letter counts twice. A slow drift or a long still hold never counts, and a letter never comes out three times in a row. One-finger letters (like the II in SKIING) double the same way. A bounce in place is not counted yet, only a slide. **Tested only on made-up tracking points.** On our made-up bench (`node tests/helpers/double-bench.mjs`), 89 to 94 of 100 made-up slides were caught at 15, 20 and 30 frames a second, and still hands, slow drift and shaking gave no false doubles; a hand wandering fast while it holds a letter gave a false double in 68 of 100 runs (at most one extra letter each). Off switch for developers: `createPipeline({ doubleLetters: false })`.
- Checked in a desktop browser with a test video made from letter photos: "CAB" built up, then "CAB." was spoken once. Not checked: live camera, real speech sound.

## Whole words (on by default since Dec 13, experimental)
- A recognized word may enter the caption automatically. "Undo word" takes it out. A lower score can produce a suggestion or nothing. The switch is under the camera, with a list of words to try. Letters, J and Z keep working at the same time: when a movement turns out to be a word, the letters read inside it are taken back.
- **The research version tested two readers.** One is ours: 39 counter words, trained from scratch on PopSign ASL v2.1 (Georgia Tech, CC BY 4.0). The other is the first-place entry from Google's 2023 Isolated Sign Language Recognition contest, 250 signs, as posted on Hugging Face (`sign/kaggle-asl-signs-1st-place`, labeled MIT); we did not train it. A word counts when their average confidence reaches 60%.
- **The contest reader is not in this public copy**, because the license of the original Kaggle notebook is not confirmed. Without it the app uses our reader alone, with a higher bar. That works, but it misses more words and is wrong more often, because our reader has never been shown a movement that is not a word.
- The research version ran both word readers in the browser (ONNX Runtime Web, MIT, and LiteRT.js, Apache 2.0, from jsDelivr). This public version runs only our 39-word model locally. Clip scores do not predict accuracy in live conversations. The separate Remote reader setting can send frames to a server. If word models fail to load, letter reading can still work.
- **What we measured, on recorded clips only** (not used to pick the numbers, but replayed while fixing bugs; details and limits in [eval/DEVIATIONS.md](eval/DEVIATIONS.md), Dec 13):

  | Recorded clips played into the page as a live camera (40 clips, 20 words, 4 people) | Words right | Wrong words | Letters typed by mistake |
  |---|---|---|---|
  | Before Dec 13 (letters only) | 0 | 0 | 37 groups |
  | Both readers | 38 | 2 | 5 letters |
  | Our reader alone (this public copy) | 30 | 3 | 7 letters |

  On saved tracking points of fluent signers at webcams (some of the same signers were in the tuning half), both readers got 141 of 193 clips right and added 3 wrong words; our reader alone got 111 right and added 6 wrong ones. On 130 clips of signs outside the 39 words, they added 10 wrong words (both) and 11 (ours alone).
- **Why it got better on webcams (Dec 14).** Both readers learned from upright phone video. A webcam picture is wide, so people reached the readers squashed sideways. The points are now stretched back first.
- **Weak spots.** Help, more, time, sick, pizza and close are often missed on webcams. Eat and food are nearly the same sign, so the app often writes "eat or food". A sign outside the 39 words is sometimes read as one of them. Signs that flow straight into each other work less well on real people than in our joined clips.
- **Not tested:** Deaf signers at a counter, an ordinary person at a live webcam, phones and tablets.

Earlier measurements of the contest reader alone:
- **Measured once, as an "at best" number.** On 766 PopSign ASL v2.1 test-split clips of the 35 counter words (Georgia Tech, CC BY 4.0; 6 people), the reader's first guess was right 93.3% of the time and the right word was in its top three 99.3% (always guessing one common sign: 3.1%; all 250 signs: 92.5% top-1). The reader was built for a contest on data from the same project, and these test people may have been in its training data (UNVERIFIED), so this is an upper bound, not proof it works for a new signer at a real counter. Details: [eval/RESULTS.md](eval/RESULTS.md).
- **Independent check (Dec 13, exploratory).** We trained our own reader without those test people. On the same 766 clips, choosing among the 35 counter words, it got 96.2% and the contest reader got 97.8%. So overlap is not needed to explain the high score, though this does not prove there was none. Our reader has been in the app since later that day. Details: [eval/RESULTS.md](eval/RESULTS.md).
- **Close calls (added Dec 11, exploratory).** The earlier contest reader could show two suggestions marked "Close call". That reader is absent from this public build. Looked at once on the same test clips: the right word was one of the two in 21 of 22 counter-set close calls, often as the second word. Small numbers, not the headline: [eval/RESULTS.md](eval/RESULTS.md), "Close calls".

## How it works
```
camera, video file or photo
        |
MediaPipe hand, body and face tracking   (in the browser, about 10 ms per photo on our test laptop)
        |
21 hand points, turned into numbers that stay the same when the hand turns, moves or is the other hand
        |
one "reader", picked in the app:   trained on photos (fitted)  |  built-in rules  |  remote reader (optional)
        |
caption builder: a letter must hold steady before it counts, letters join into words
        |
big caption on the screen
```
- **Front end:** one web page (`index.html`) plus small plain-JavaScript files in `src/`. No framework and no build step.
- **Sign logic:** `src/signs/`. Every reader has the same shape (`src/signs/recognizer.js`), so a better one can be swapped in without touching the page.
- **Fitted reader:** `models/letters-knn.json`, 146 KB. It is nearest-neighbor matching: it finds the saved hand shape closest to the one it sees. It is not a neural network, and it runs in about 0.1 ms.
- **Back end (optional):** `server/server.mjs`, plain Node with nothing to install. It serves the page and can pass a camera frame to a vision model **you** run, set only through environment variables (`COUNTERSIGN_MODEL_URL`, `COUNTERSIGN_MODEL_NAME`, `COUNTERSIGN_MODEL_KEY`). No model address or key is stored in this repo. With nothing set, it answers "no model configured" and the page says so.
- **Tests:** `node --test 'tests/*.test.mjs'` (no installs).

## Measured
We wrote the test method down first ([eval/FROZEN.md](eval/FROZEN.md)), then ran it once. Full write-up: [eval/RESULTS.md](eval/RESULTS.md).

| What | Result |
|---|---|
| Fitted reader, 24 letters, 260 held-back photos | **72.7% right** (189 of 260). When it gave an answer it was right 83.6% of the time. |
| Built-in rules, same photos | 13.5% right (35 of 260). They rarely answer on these photos; see the note below. |
| Always guessing the most common letter | 4.6% |
| Hand tracker finds a hand | 90% of photos (641 of 712) |
| Hand tracker speed | median 9.9 ms per photo, 90th percentile 11 ms, in a Chromium browser on one Mac laptop, using the graphics chip |
| Reader speed after tracking | fitted 0.11 ms, rules 0.003 ms per frame |

Read these numbers with care:
- The photos come from one public set, ["American Sign Language Letters" by David Lee](https://universe.roboflow.com/david-lee-d0rhs/american-sign-language-letters) (CC BY 4.0 copy), 25 to 30 photos per letter. It does not say who signed each photo. It is probably fewer than 10 people, and the same people are in the photos the reader learned from and the photos it was tested on. **A new person's hand will likely score lower.**
- Many photos show the hand from the signer's own side. The built-in rules were written for a palm-facing camera, which is part of why they score so low here.
- This photo test measured still letters only. Separate checks of motions and recorded words above do not measure real conversations at a counter.

## Limits
- The experimental camera reader tries to recognize fingerspelled letters and 39 isolated words. It can miss or misread signs. It works best with one hand in clear view and it confuses similar shapes (R with U, M with S, O with A in our test). Full-sentence ASL, with its grammar on the face and body, is not covered.
- The fitted reader learned from 352 hand shapes from a few people. The motion signs have only been tested on made-up tracking points.
- It is not a replacement for a qualified interpreter, especially for medical, legal or other high-stakes conversations.
- Translating free speech into Spanish or Chinese needs a browser with a built-in translator (recent desktop Chrome or Edge). Elsewhere, like iPad Safari, only the built-in phrases and common words get a translation, and other sentences are marked as having none. Nobody has checked any of the Spanish or Chinese, built-in or by the browser.
- Mandarin captions have not been tried with a real voice yet.

## How it compares to what others have built
Links were opened on Dec 9, 2026. "Not stated" means the source did not say. The longer version, with 30 sources, is in [docs/research/2026-12-09-comparison.md](docs/research/2026-12-09-comparison.md).

| | Runs where | Cost | Reads | Does video leave the device? | Published accuracy |
|---|---|---|---|---|---|
| **Countersign** | Any browser, one web page | Free, no account | Staff speech, taps, typing, phone texts, 24 letters and 7 signs | No by default. Only if you turn on "Remote reader" with your own server | 72.7% on our 260-photo letter test (above) |
| [Google SL2T in Gboard and Live Transcribe](https://deepmind.google/blog/putting-sign-language-ai-into-users-hands/) | Pixel 11 phones; body points go to Google's servers | No added cost | ASL sentences to English text | No, only body-point coordinates are sent | 70 BLEURT on FLEURS-ASL (a translation-quality score, not percent correct) |
| [Sign-Speak](https://news.syr.edu/2025/11/12/university-piloting-ai-powered-asl-interpreting-service-sign-speak/) | App; needs a connection | Not stated | ASL to English and back | Not stated | None found |
| [sign/translate (Rylo Translate)](https://github.com/sign/translate) | Browser web app | Free for people, non-profits and schools; businesses need a paid license | Speech to sign and sign to speech | "Local when possible" per its privacy page | None in its README |
| [syauqy/handsign-tensorflow](https://github.com/syauqy/handsign-tensorflow) | Browser | Free | ASL alphabet hand poses, by rules | Not stated | None |
| [Aira ASL](https://aira.io/introducing-aira-asl-for-the-deaf-community-first-pilot) | Phone app, live human interpreter | Free at partner sites | Everything (a person watches) | Yes, it is a video call | Does not apply |

**What Countersign does differently**
- **It is built for one place, the counter.** In a [2023 survey of 32 Deaf and hard-of-hearing ASL users](https://www.microsoft.com/en-us/research/uploads/prod/2023/10/Automatic_Sign_Language_Translation_Perspectives.pdf), visiting a business got the highest willingness rating for automatic translation, and 91% named data privacy as a concern.
- **It does not lean on sign reading alone.** Captions, tap phrases, typing and texting from the customer's own phone keep working when the camera gets a sign wrong. That matters because sign reading from video is still unreliable everywhere: Google's own fingerspelling benchmark, built from 147 Deaf signers, [still had an 11.1% character error rate](https://arxiv.org/abs/2407.15806), and Google says its tool ["should not be used for emergency situations"](https://support.google.com/gboard/answer/17468449).
- **The camera part runs in the browser by default,** with no account and no special phone.
- **It publishes its own test, method and weak spots.** Most popular GitHub sign-reading demos we looked at report no accuracy on people outside their own recordings.

**Where others are clearly ahead**
- **Google SL2T reads real ASL sentences.** Countersign reads letters and a handful of signs. That is a huge gap.
- **Human interpreters** (Aira ASL, video remote interpreting) are still the right answer for anything complex or high-stakes.
- **Deaf involvement.** Google's work is led by a Deaf Googler with an advisory committee of Deaf organizations; Sign-Speak is described as Deaf-owned. Countersign has had no Deaf tester or adviser yet. [Deaf-led research](https://arxiv.org/abs/2403.02563) says this matters a lot.
- **Countersign is not the first in-browser or on-device sign reader.** [SLAIT did webcam sign recognition in 2021](https://techcrunch.com/2021/04/26/slaits-real-time-sign-language-translation-promises-more-accessible-online-communication/) with a larger vocabulary, then moved to teaching ASL in 2023.

## Why not a vision-language model?
We looked at the fast "vision-language models" (AI models that answer questions about pictures), such as Apple's FastVLM and SmolVLM. Notes: [docs/research/2026-12-09-fast-vision-models.md](docs/research/2026-12-09-fast-vision-models.md).
- General models of this kind do poorly on signs. In [one 2026 study on 300 ASL signs](https://arxiv.org/abs/2604.11225), Gemini 2.5 Pro scored 24.40% and Qwen3-VL-30B scored 1.35%, while a small model trained on signs scored 89.97%.
- FastVLM's model license is for research only, so it cannot ship in a product.
- A model like that needs a strong computer or a paid service. Hand points plus a tiny reader run on a tablet in the browser.

So Countersign uses hand tracking plus a small fitted reader. The back end keeps a door open: if a model trained on signs appears, it plugs into the same "reader" slot. We have **not** measured any vision-language model ourselves.

## Privacy
- Camera video and hand points stay on the device by default and are not uploaded. The one exception: if you run the optional back end with your own vision model and pick "Remote reader", camera frames go to that model's address.
- Clear empties notes, drafts and the conversation in this tab. Check other tabs before the next visit. On the updated phone page, leaving the chat or losing the link clears messages, translations and drafts. Returning to a hidden page requires fresh confirmation from the same counter. Back does not restore a chat. After ten seconds without a reply the phone ends the link. Scan a new code to start again. Older phone pages must refresh online before joining. Staff cannot remotely erase words on an offline or powered-off phone or a closed page. Clear resets the speech language, layout and idle timer, drops new signs and stops using any previously saved signs. Older saved signs stay in this browser. Anyone using it can choose to show them for one visit under Teach a sign. To erase the saved copy, choose Forget saved signs and confirm.
- Live captions use the browser's own speech service. Depending on the browser, speech may be sent to a remote service. Typing works without microphone access.
- Phone texting uses WebRTC, which is built into browsers and encrypts the messages. The free PeerJS service helps the two devices find each other. Depending on the network, a relay may carry encrypted messages. Some networks block that too; then the phone link will not connect.
- The hand-tracking model, the phone-link and QR code libraries, and the fonts load from public servers (jsDelivr, Google) when used.

## How to run it
**On a computer** (needs [Node](https://nodejs.org) 20 or newer, nothing else to install):
```
node server/server.mjs
```
Then open `http://127.0.0.1:8812`. Double-clicking `index.html` no longer loads the sign reader, because browsers block its script files when a page is opened straight from disk.

**On a tablet or phone:** host the folder on any static https site, such as GitHub Pages (Settings → Pages → branch `main`, `/ (root)`). Everything except "Remote reader" works with no back end. Allow the camera and microphone when asked.

**At the counter:** if you choose Start camera, the app initially requests the front camera. Tap "Use back camera" if the screen should face staff while the back camera faces the customer.

## Tested so far
- The earlier build reported 494 automatic checks of the sign logic, double letters, caption builder, sentence builder, scoring, back end, accessibility (contrast, screen readers, focus), the offline copy and the town office screen (`npm test`). 57 of them open the page in a real browser at phone, tablet and laptop size; they need Playwright and are skipped without it ([how to run them](tests/helpers/browser.mjs)).
- The letter readers on 712 real photos (see [Measured](#measured)).
- The page in a desktop browser at tablet and phone width, using photo and video files in place of a live camera. A photo went all the way to a caption. A short test video was tracked, but that clip was too short to produce a caption in our check.
- Phone texting between two browser windows over the real PeerJS service (earlier version).

## Not tested yet
- No deaf customer has used it yet.
- J, Z, double letters, whole sentences and whole words have not been tested with a person signing live, only on recorded clips or made-up points. To try them yourself: [TRY-IT.md](TRY-IT.md).
- The live camera and live captions have not been tried with a real person signing or a real voice in this version. The test browser had no camera or microphone.
- Not tried on a real tablet, or with phone texting between two real devices.
- The optional remote model path has only been tested with a stand-in model, never a real one.

## Next steps
1. **Build it with Deaf people.** Find Deaf testers and advisers, through a local Deaf organization or school, before expanding sign recognition. Deaf communities ask that tools like this be led by Deaf people and treated as a supplement to interpreters, not a replacement.
2. Test the letter reader on new people and a palm-facing camera, and add examples from more signers.
3. Have fluent speakers check the Spanish and Chinese, and add more languages.
4. **Teach our word reader to say "none of these".** Our 39-word reader always leans toward one of its words. It needs training examples of other movements, spelling and idle hands, and more words (how much). Datasets like [ASL Citizen](https://www.microsoft.com/en-us/research/project/asl-citizen/dataset-license/) are limited to non-commercial research use, so nothing in this repo is trained on them. We did use tracking points from some ASL Citizen clips to find out why J failed and to check the word reader on webcams.
5. Full-sentence ASL translation is not on the plan. Researchers have not solved it yet. Signs blend together, and grammar is carried by the face and body as well as the hands.

## How it was made
Built by Jayden Ling with AI help: Claude (Anthropic) wrote most of the code, the tests, the measurement and this README, and Codex (OpenAI) reviewed an earlier version and designed an earlier look of the town office page. Plain HTML and JavaScript, no accounts, no API keys, no build step. Phone link: [PeerJS](https://peerjs.com) (MIT) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). Hand tracking: [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache 2.0). Whole words: our own reader trained on [PopSign ASL v2.1](https://signdata.cc.gatech.edu/) (Georgia Tech, CC BY 4.0) run with [ONNX Runtime Web](https://onnxruntime.ai) (MIT), and the first-place Google ISLR contest reader as posted on Hugging Face (`sign/kaggle-asl-signs-1st-place`, labeled MIT) run with [LiteRT.js](https://www.npmjs.com/package/@litertjs/core) (Apache 2.0). Test photos: "American Sign Language Letters" by David Lee, via the Roboflow 100 copy `sign-language-sokdr` (CC BY 4.0).

## License
[MIT](LICENSE) for the code. The test photos are not in this repo; they are CC BY 4.0 (credit above).
