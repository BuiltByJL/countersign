// "Try it" (added Dec 22, 2026, town office only): one person on one laptop plays both sides of a
// short talk between a made-up Deaf resident and a made-up clerk. It is a demo on its own stage:
// nothing is sent, saved, logged, spoken aloud or put on the real caption.

// from: who acts. kind: "tap" a phrase, "typed" (already in the box, then Send), "speech" (acted
// out; on the real screen the words come from the microphone).
export const visitVersion = 1;
export const STEPS = [
  { from: "customer", kind: "tap", text: "I need a form", button: "I need a form",
    ask: "You are the resident, and you can't hear the clerk. Tap a phrase on the phone." },
  { from: "owner", kind: "tap", text: "Please fill out this form", button: "Please fill out this form",
    ask: "Now you are the clerk. The request is big on your screen. Answer with one tap." },
  { from: "customer", kind: "typed", text: "Where do I bring it back?", button: "Send",
    ask: "You are the resident again. This question is typed for you. Send it." },
  { from: "owner", kind: "speech", text: "Bring it back to Window 2.", button: "Say it (acted out)",
    ask: "You are the clerk. Tap to simulate speech. Real captions need a supported browser and microphone permission." }
];
export const DONE_LINE = "Demo done. The made-up resident got an answer: bring the form back to Window 2.";
export const DEMO_LABEL = "Demo with made-up people. Nothing is sent or saved.";
export const LIMITS = "A prototype. No Deaf person has tested it. It does not replace an interpreter. Spanish and Chinese wording has not been checked by anyone. Claude, an AI, wrote most of the code.";

// What both screens show after the first `done` steps.
export function stateAfter(done) {
  const n = Math.max(0, Math.min(STEPS.length, Math.floor(done) || 0));
  const phone = STEPS.slice(0, n).map((s) => ({ mine: s.from === "customer", text: s.text }));
  const last = n ? STEPS[n - 1] : null;
  return { n, screen: last ? { from: last.from, text: last.text } : null, phone, next: STEPS[n] || null };
}

const WORD_MS = 220;
const HTML_LANG = { zh: "zh-Hans", es: "es" };   // so screen readers use the right voice

export function mountTryIt(doc, talk) {
  const opener = doc.getElementById("tryBtn");
  if (!opener) return;
  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };

  const dialog = make("dialog", "try");
  dialog.id = "tryIt";
  dialog.setAttribute("aria-labelledby", "tryTitle");
  const head = make("div", "try-head");
  const titles = make("div");
  const title = make("h2", "", "One talk, both sides");
  title.id = "tryTitle";
  const unchecked = make("p", "try-label unchecked");   // filled in while Spanish or Chinese is picked
  unchecked.hidden = true;
  titles.append(title, make("p", "try-label", DEMO_LABEL), unchecked);
  const close = make("button", "quiet", "Close");
  close.type = "button";
  head.append(titles, close);

  const ask = make("p", "try-ask");
  ask.id = "tryAsk";
  ask.setAttribute("aria-live", "polite");
  const progress = make("div", "try-progress");
  progress.setAttribute("aria-hidden", "true");  // the step number is also in the spoken prompt
  const segments = STEPS.map(() => make("span"));
  progress.append(...segments);

  const panes = make("div", "try-panes");
  function pane(className, dot, name) {
    const box = make("section", "try-pane " + className);
    const h = make("h3");
    h.append(make("span", "dot " + dot), doc.createTextNode(name), make("span", "try-turn", "Your turn"));
    box.setAttribute("aria-label", name);
    box.append(h);
    return box;
  }
  const office = pane("try-office", "owner", "Office screen (clerk)");
  const caption = make("div", "try-caption");
  caption.setAttribute("aria-live", "polite");
  const who = make("div", "try-who"), msg = make("div", "try-msg"), other = make("div", "try-other");
  const mark = make("div", "try-mark unchecked");   // the note at the top scrolls away on a phone; this stays with the words
  mark.hidden = true;
  caption.append(who, msg, other, mark);
  const officeAct = make("div", "try-act");
  office.append(caption, officeAct);

  const phone = pane("try-phone", "customer", "Resident's phone");
  const list = make("ol", "try-msgs");
  const phoneAct = make("div", "try-act");
  phone.append(list, phoneAct);
  panes.append(office, phone);

  const end = make("div", "try-end");
  end.hidden = true;
  const again = make("button", "", "Play again");
  const real = make("button", "primary", "Try typing as Resident");
  again.type = real.type = "button";
  const buttons = make("div", "try-end-buttons");
  buttons.append(real, again);
  end.append(make("p", "try-limits", LIMITS), buttons);

  dialog.append(head, progress, ask, panes, end);
  doc.body.append(dialog);

  let done = 0, timer = null, run = 0;
  const lang = () => (talk?.lang ? talk.lang() : "en");
  const nameOf = (from) => talk?.labels?.[from]?.[lang()] || (from === "owner" ? "Staff says:" : "Resident says:");

  function showCaption(from, text) {
    who.textContent = from ? nameOf(from) : "Ready";
    who.lang = (from && talk?.labels?.[from]?.[lang()] && HTML_LANG[lang()]) || "en";
    who.className = "try-who " + (from || "");
    msg.textContent = text || "Captions show here, big.";
    other.textContent = "";
    const want = lang(), mine = run;
    if (!from || want === "en" || !talk?.translate) return;
    talk.translate(text, want).then((t) => {
      if (mine !== run || msg.textContent !== text) return;
      other.lang = HTML_LANG[want] || "en";
      other.textContent = t;
      // The next button already had the focus, and these lines push it down: keep all of it on a small screen.
      const next = doc.activeElement;
      if (dialog.contains(next)) next.scrollIntoView({ block: "nearest" });
    });
  }

  function render(focus) {
    run++;
    caption.setAttribute("aria-live", "polite");
    const s = stateAfter(done);
    showCaption(s.screen?.from, s.screen?.text);
    list.textContent = "";
    for (const m of s.phone) {
      const li = make("li", m.mine ? "me" : "them");
      if (!m.mine) li.append(make("small", "", "Staff"));
      li.append(doc.createTextNode(m.text));
      list.append(li);
    }
    list.scrollTop = list.scrollHeight;
    officeAct.textContent = "";
    phoneAct.textContent = "";
    office.classList.toggle("turn", s.next?.from === "owner");
    phone.classList.toggle("turn", s.next?.from === "customer");
    end.hidden = !!s.next;
    segments.forEach((bar, i) => {
      bar.classList.toggle("complete", i < s.n);
      bar.classList.toggle("current", i === s.n);
    });
    ask.textContent = "";
    if (!s.next) {
      ask.textContent = DONE_LINE;
      if (focus) real.focus();
      return;
    }
    ask.append(make("strong", "", `Step ${s.n + 1} of ${STEPS.length}`), doc.createTextNode(" " + s.next.ask));

    const step = s.next;
    const act = step.from === "owner" ? officeAct : phoneAct;
    if (step.kind === "typed") act.append(make("div", "try-draft", step.text));
    const btn = make("button", "primary", step.button);
    btn.type = "button";
    btn.setAttribute("aria-describedby", ask.id);
    btn.addEventListener("click", () => {
      btn.disabled = true;
      if (step.kind === "speech") speakWords(step, advance);
      else advance();
    });
    act.append(btn);
    if (focus) btn.focus();
  }

  // Acted-out speech: the words arrive one at a time, the way live captions do.
  function speakWords(step, then) {
    const words = step.text.split(" ");
    const still = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) { then(); return; }
    let i = 0;
    const mine = ++run;
    caption.setAttribute("aria-live", "off");   // half-said lines change every moment; the finished one is read
    who.lang = "en";
    who.textContent = "Staff is talking…";
    who.className = "try-who owner";
    other.textContent = "";
    const tick = () => {
      if (mine !== run) return;
      msg.textContent = words.slice(0, ++i).join(" ");
      if (i < words.length) timer = setTimeout(tick, WORD_MS);
      else timer = setTimeout(then, WORD_MS);
    };
    tick();
  }

  function advance() { done++; render(true); }
  function restart() { clearTimeout(timer); done = 0; render(true); }
  function shut() {
    clearTimeout(timer);
    run++;
    if (dialog.close) dialog.close(); else dialog.removeAttribute("open");
    opener.focus();
  }

  opener.addEventListener("click", () => {
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
    restart();
  });
  close.addEventListener("click", shut);
  real.addEventListener("click", () => {
    shut();
    doc.defaultView?.scrollTo?.(0, 0);
    doc.querySelector('.side-tabs [data-side="customer"]').click();
    doc.getElementById("customerInput").focus();   // leave existing drafts untouched
  });
  again.addEventListener("click", restart);
  dialog.addEventListener("cancel", () => { clearTimeout(timer); run++; });
}
