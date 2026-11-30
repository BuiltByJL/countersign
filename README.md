<p align="center"><img src="logo-wordmark.svg" width="360" alt="Countersign"></p>

<p align="center"><b>ASL live captions for any counter.</b> Free, no account, one web page.</p>

**Countersign is a prototype web app that helps a deaf customer and hearing staff talk at a counter when no interpreter is there:** a deli, a restaurant, a pharmacy, a corner store, a front desk, anywhere someone needs to be understood.

Set a tablet on the counter. Staff speak and their words appear as large captions. The customer taps a phrase, types, or texts from their own phone by scanning a QR code. Captions can show in English, Spanish or Chinese.

> **Status: prototype.** Captions from speech, typed messages, tapped phrases and texting from the customer's own phone work today. Turning ASL signing into text is the next step and is **not built yet**. The camera box shows the customer live, and an early experiment can match a few hand shapes someone taught it, but that is not ASL translation.

<p align="center"><img src="demo.gif" width="720" alt="Countersign demo: tapping phrases, translations, and texting from a phone"></p>

<p align="center"><img src="screenshot.png" alt="Countersign on a tablet-size screen, showing a caption with a translation" width="720"></p>
<p align="center"><img src="screenshot-phone.png" alt="A customer texting the counter from their phone" width="240"></p>

## Free, always
Countersign is free. No account, no ads, no paid version. Being understood at a counter shouldn't cost anything, for the customer or for the business. The whole app is one web page: open it and it works.

## What it does
| Feature | How it works |
|---|---|
| **Live captions** | Staff tap "Start live captions" and talk. The browser's speech recognition shows the words in big letters. Needs a browser with speech recognition and microphone permission; some browsers also need internet. |
| **Text from a phone** | The tablet shows a QR code. The customer scans it with their phone camera and gets a simple texting screen. What they type shows up big on the tablet, and what staff say (captions, replies and notes) shows up on their phone. No app to install, nothing to hand back and forth. |
| **Quick phrases** | Customer buttons like "How much is this?" and "Do you have…". Staff replies like "Over there" and "Cash or card?". |
| **Typing** | Either person can type. The message shows in big letters. |
| **English / Español / 中文** | Pick a language and the speaker label switches to it, with a translation under each message. Built-in phrases and common words have fixed translations; other text uses the browser's on-device translator where it has one, or says "no translation yet". |
| **Live tracking** | The front camera shows the signing customer in a box on screen, with three trackers drawn on top, all running on the device (Google MediaPipe): **both hands** (21 points each), **arms and shoulders**, and a **face mesh with eyes and irises**. A live readout shows raw signals ASL uses: where the hands are in the signing space, elbow angles, eyebrows (raised or furrowed), mouth shape, gaze direction and head tilt. Each layer can be turned on or off. These are measurements, not a translation. |
| **Teach-a-sign experiment** | Teach it a hand shape (type a word, wait for the 3-second countdown, then hold the sign for about 2.5 seconds). When it sees that shape again, the word appears as a caption. Hand shape only; an early test, not ASL recognition. |
| **Read aloud** | Reads the customer's messages out loud for staff. Can be turned off. |
| **Notes** | A side notepad for anything that needs more room, like an order, an address or a price list. "Show on caption" puts it on the big screen. Notes are not saved. |
| **Conversation log** | Every message with the time it was shown, newest first. |
| **Flip, text size, clear** | Flip turns the caption upside down for the person across the counter. + and − change text size. |
| **Fingerspelling help** | A link to Lifeprint's free fingerspelling lessons. |

## What it does NOT do yet (honest limits)
- It does **not** translate ASL. Real ASL uses hand shape, movement, facial expression and grammar together. Recognizing that is the next step.
- The teach-a-sign experiment only matches **hand shapes someone taught it** on that device.
- It is not a replacement for a qualified interpreter, especially for medical, legal or other high-stakes conversations.
- The Spanish and Chinese translations were written with AI help and have not been checked by fluent speakers yet.

## Privacy
- Camera video and hand points stay on the device and are never uploaded.
- Notes and the conversation stay on the page and are not saved. Taught signs are saved only in that browser.
- Live captions use the browser's own speech service. In Chrome, staff speech is sent to Google to be turned into text.
- Phone texting goes directly between the two devices over WebRTC (encrypted, built into browsers). The free PeerJS server only helps the two devices find each other. Some Wi-Fi networks block direct connections; then the phone link will not connect.
- The hand-tracking model, the phone-link and QR code libraries, and the fonts load from public servers (jsDelivr, Google) when used.

## How to run it
**On a computer:** double-click `index.html`. Phrases, typing and translations work right away. The camera, microphone and phone link need the https link below.

**On a tablet or phone (GitHub Pages):**
1. Make a new public repository on GitHub, for example `countersign`.
2. Upload all the files in this folder: `index.html`, `README.md`, `logo.svg`, `logo-wordmark.svg`, `demo.gif`, `screenshot.png` and `screenshot-phone.png` ("Add file → Upload files").
3. Go to **Settings → Pages**. Under "Branch", pick `main` and `/ (root)`, then **Save**.
4. Open `https://<your-username>.github.io/countersign/` on the tablet. Allow the camera and microphone when asked.

**At the counter:** the app starts with the front camera. Tap "Use back camera" if the screen should face staff while the back camera faces the customer.

## Tested so far
- Every button, phrase, typing, notes, flip, text size, clear, all three languages and the no-speech fallback, at tablet and phone width, in a desktop browser.
- Phone texting between two browser windows over the real PeerJS service: customer to tablet, staff to phone, and phrase buttons.
- All three trackers (hands, body, face) loading and running together in Chrome on a test video feed, with the readout updating and the layer switches working.
- The sign-matching math, with made-up hand data.

## Not tested yet
- No deaf customer has used it yet.
- Tracking has not been tried on a real person: the test feed had no person in it. The camera box and live captions have not been tried with a real camera, a real voice or real signs.
- Not tried on a real tablet, or with phone texting between two real devices.

## Next steps
1. **Build it with Deaf people.** Find Deaf testers and advisers, through a local Deaf organization or school, before adding sign recognition. Deaf communities ask that tools like this be led by Deaf people and treated as a supplement to interpreters, not a replacement.
2. Have fluent speakers check the Spanish and Chinese, and add more languages.
3. **Limited sign recognition, labeled as limited.** Train a small model on hand, face and body points to recognize 50–100 common counter signs. It would only *suggest* a match for the person to confirm, never speak on its own. The plan is to use [PopSign ASL v1.0](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/) from Georgia Tech: 250 signs from 47 signers, licensed CC BY 4.0, which allows sharing a trained model with credit. Datasets like [ASL Citizen](https://www.microsoft.com/en-us/research/project/asl-citizen/dataset-license/) are limited to non-commercial research use, so they are not part of the plan.
4. Full-sentence ASL translation is not on the plan. Researchers have not solved it yet. Signs blend together, and grammar is carried by the face and body as well as the hands.

## How it was made
Built by Jayden Ling with AI help: Claude (Anthropic) wrote most of the code, and Codex (OpenAI) reviewed it. One file, plain HTML and JavaScript, no accounts, no API keys, no build step. Phone link: [PeerJS](https://peerjs.com) (MIT) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). Hand tracking: [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache 2.0).
