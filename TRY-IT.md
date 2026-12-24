# Try it in Chrome (5 minutes, 10 with the extras)

Use Chrome. Some browsers built into other apps block the camera and microphone.

## Start (2 minutes)
1. **Open Terminal.** Press Command and Space together, type `Terminal`, press Return. A window with a text cursor opens.
2. **Check that Node is there** (the program that runs Countersign on this Mac). Paste this and press Return:
   `node -v`
   - Worked: a version number like `v24.15.0`.
   - Didn't work: `command not found`. Stop: Node needs installing first (nodejs.org).
3. **Start Countersign.** Paste this and press Return:
   `cd` into the folder where you saved Countersign, then: `node server/server.mjs`
   - Worked: the line `Countersign is at http://127.0.0.1:8812/`. Leave this window open while you test.
   - Says the port "is already in use": another copy is running. Either use the copy that's already running, or paste the command the message gives (it ends in `--port 8820`), then open `http://127.0.0.1:8820` in Chrome instead of the address in step 4.
4. **Open the page.** In Chrome, go to `http://127.0.0.1:8812`.
5. **Start the camera.** Scroll down to **Sign reading (experimental)** and tap **Start camera**. Chrome then asks to use the camera: click **Allow**. Dots and lines should appear on your hand.
6. **When you're done:** click the Terminal window and press Control and C together. That stops Countersign.

## The 5 checks that matter most
Write one word per row: **worked**, **missed**, or **wrong** (and what you saw).

| # | Do this | What should happen | Still unproven |
|---|---|---|---|
| 1 | Hold still letters: A, B, L, V, Y | Each shows on the big caption after about a third of a second | 72.7% on photos of other people. Your hand may do worse. |
| 2 | Spell **HELLO**: for the second L, slide your hand a little to the side | "HELLO" builds, with two Ls | Double letters are new (Dec 11) and tested on made-up hand points only. A bounce in place is not counted yet, only a slide. |
| 3 | Drop your hand for 2 seconds | "HELLO." appears, is read aloud once, one line goes in the log | Does the voice say "hello" or spell it? Did 2 seconds feel too short? |
| 4 | Sign **J** the normal way: pinky up, palm to the camera, then **turn your wrist** so the back of your hand faces the camera, pinky still up. Hold the end for a beat | A "J", with no extra "I" before it | Found in most real webcam clips of J from fluent signers (Dec 13), never tried by you. |
| 5 | Wait until it says "Word reading is on". Sit back so your face and shoulders show. Sign **hello**, **thank you**, **please**, **water**, one at a time, and lower your hand after each | Each word goes into the caption by itself, under half a second after you finish. "Just read:" under the camera shows the last one | Good on recorded clips. Never tried by a person live. |

**If J or a word fails:** open the page with `?signlog=1` at the end of the address (`http://127.0.0.1:8812/?signlog=1`), do the sign a few times, and tap **Save log** within 20 seconds. The file lands in Downloads. It holds dots for the hands and arms and what the app decided, no video. That file shows exactly what went wrong.

## Extras, if you have 5 more minutes
| # | Do this | What should happen | Still unproven |
|---|---|---|---|
| 6 | Sign **Z** (index finger draws a Z) | A "Z" joins the word | Same as J. |
| 7 | Hold the I shape and wave your hand around fast | Nothing new should appear | Known weak spot: a false J. |
| 8 | Hold L and move your hand around, stopping now and then | Often one extra L, never LLL | Known weak spot: on our made-up bench a hand wandering fast while holding a letter typed one extra letter in 68 of 100 runs. Write down how many extra Ls you got in 5 tries. |
| 9 | Spell two words with a short stop between | Both words in one sentence | The 2-second pause may cut it early. |
| 10 | Tap **Done** mid-sentence, then **Undo word** | Done ends it now. Undo removes the last word | |
| 11 | Spell your name, then sign a word | The letters stay, and the word comes after them | Fast spelling is missed: each letter needs a third of a second hold. |
| 12 | Cover the camera, or pick a text file with **Use a photo** | A plain message says what went wrong | |
| 13 | Tap **Sign reading (experimental)** on the customer's side to close it. Tap each of the four "How would you like to talk?" buttons. Then tap **Sign reading** again | The camera part goes away and comes back; each button shows the choice big and starts that way of talking | The button wording is a draft until a Deaf adviser sees it. |

## Then
Keep the row numbers with your one-word answers, plus anything odd. That is the most useful feedback for the build.

## Known limits
- No Deaf person has tested this. It is not a replacement for an interpreter.
- It does not translate ASL grammar. Words come out in the order they were signed.
- Words: 39 only. "Harder to read" under the camera lists the ones that often fail. Time, sick, pizza and close are the weakest at a webcam.
