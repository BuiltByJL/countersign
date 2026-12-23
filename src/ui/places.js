// Where the page is being used (added Dec 22, 2026). The shop counter is the default and is
// written in index.html. "?place=office" is a town office clerk's window or a school front office:
// this file holds what changes there.
// A plain script (not a module), so it is ready before the page's first script runs.
// The Spanish and Chinese below were written with AI help. Nobody has checked them.
(function (root) {
  "use strict";

  function readPlace(search) {
    try { return new URLSearchParams(search || "").get("place") === "office" ? "office" : "shop"; }
    catch (e) { return "shop"; }
  }

  var OFFICE = {
    // A phrase ending in "…" or "$" goes into the typing box to be finished.
    customerPhrases: [
      "Hello", "Yes", "No", "I need a form", "Where do I go for…", "What do I need to bring?",
      "How much is the fee?", "Can you write it down?", "Please face me so I can read",
      "I need a sign language interpreter", "Thank you"
    ],
    ownerPhrases: [
      "Yes", "No", "One moment, please", "Please fill out this form", "Do you have photo ID?",
      "Please sign here", "Please go to Window 2", "The fee is $", "Please come back on…", "Thank you"
    ],
    // Always on screen. The rest are one tap away, under "More phrases".
    firstPhrases: ["Yes", "No", "One moment, please", "Please fill out this form", "Do you have photo ID?", "Please sign here",
      "I need a form", "Where do I go for…", "What do I need to bring?", "I need a sign language interpreter"],
    // Keys: lower case, without a final "." or "!".
    dict: {
      zh: {
        "where do i bring it back?": "我拿去哪里交？",
        "bring it back to window 2": "请交回2号窗口",
        "i need a form": "我需要一张表格",
        "what do i need to bring?": "我需要带什么？",
        "how much is the fee?": "费用是多少？",
        "i need a sign language interpreter": "我需要一位手语翻译",
        "please fill out this form": "请填写这张表格",
        "do you have photo id?": "您有带照片的身份证件吗？",
        "please sign here": "请在这里签名",
        "please go to window 2": "请到2号窗口",
        "i'd like to type on my phone": "我想用手机打字",
        "i'd like to type here": "我想在这里打字",
        "can we write on paper, please?": "请问我们可以写在纸上吗？",
        "please talk. i'll read the captions": "请说话，我会看字幕"
      },
      es: {
        "where do i bring it back?": "¿Dónde lo entrego?",
        "bring it back to window 2": "Entréguelo en la ventanilla 2",
        "i need a form": "Necesito un formulario",
        "what do i need to bring?": "¿Qué necesito traer?",
        "how much is the fee?": "¿Cuánto es la tarifa?",
        "i need a sign language interpreter": "Necesito un intérprete de lengua de señas",
        "please fill out this form": "Por favor, complete este formulario",
        "do you have photo id?": "¿Tiene una identificación con foto?",
        "please sign here": "Por favor, firme aquí",
        "please go to window 2": "Por favor, vaya a la ventanilla 2",
        "i'd like to type on my phone": "Quiero escribir en mi teléfono",
        "i'd like to type here": "Quiero escribir aquí",
        "can we write on paper, please?": "¿Podemos escribir en papel, por favor?",
        "please talk. i'll read the captions": "Hable, por favor. Leeré los subtítulos"
      }
    },
    labels: {
      owner:    { en: "Staff says:", es: "El personal dice:", zh: "工作人员说：" },
      customer: { en: "Resident says:", es: "El residente dice:", zh: "居民说：" },
      signed:   { en: "Resident signed:", es: "El residente dijo en señas:", zh: "居民打手语：" },
      signing:  { en: "Resident is still signing…", es: "El residente sigue haciendo señas…", zh: "居民还在打手语…" }
    }
  };

  // Shop wording to office wording, for text on the page and messages the scripts write.
  // "counter words" (what the sign reader knows) stays as it is.
  var SWAPS = [
    [/\bCustomer\b/g, "Resident"],
    [/\bcustomer\b/g, "resident"],
    [/\bThe counter ended\b/g, "The office ended"],
    [/\bthe counter screen\b/g, "the office screen"],
    [/\b(at|to) the counter\b/gi, "$1 the window"]
  ];
  function officeWords(text) {
    return SWAPS.reduce(function (t, s) { return t.replace(s[0], s[1]); }, String(text));
  }

  // Lines that need more than a word swap: [selector, what to set, office wording].
  var PAGE = [
    ["meta[name=theme-color]", "content", "#ffffff"],
    [".tagline", "textContent", "Captions and texting for Deaf residents at a town office"],
    ["#ownerSend", "textContent", "Show to resident"],
    ["#customerSend", "textContent", "Show to staff"],
    ["#prefTitle span", "textContent", "Optional. Resident: tap one and staff will follow."],
    ["#notes", "placeholder", "Anything that needs more room, like a room number or a list of papers to bring"],
    ["meta[name=description]", "content", "Countersign for a town office window or a school front office: a prototype with live captions, typing and texting from a Deaf resident's own phone."]
  ];

  function applyOfficePage(doc) {
    doc.title = "Countersign · Town office and school front office";
    PAGE.forEach(function (row) {
      var el = doc.querySelector(row[0]);
      if (!el) return;
      if (row[1] === "textContent") el.textContent = row[2];
      else el.setAttribute(row[1], row[2]);
    });
    // Every other "customer" on the page, in text and in the labels screen readers hear.
    var walker = doc.createTreeWalker(doc.body, 4);   // 4: text nodes only
    var node;
    while ((node = walker.nextNode())) {
      var tag = node.parentNode && node.parentNode.nodeName;
      if (tag === "SCRIPT" || tag === "STYLE") continue;
      var next = officeWords(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    ["aria-label", "placeholder", "title"].forEach(function (name) {
      Array.prototype.forEach.call(doc.querySelectorAll("[" + name + "]"), function (el) {
        el.setAttribute(name, officeWords(el.getAttribute(name)));
      });
    });
    Array.prototype.forEach.call(doc.querySelectorAll(".office-only"), function (el) { el.hidden = false; });
    doc.body.classList.add("office");
    // "Start live captions" sits beside the Staff heading, so the phrases are right under the caption.
    var head = doc.querySelector(".card.staff .card-h"), listen = doc.querySelector("#listenBtn");
    if (head && listen) head.appendChild(listen);
    // Match the phone link on the resident side to the microphone on the staff side.
    var shortcut = doc.querySelector("#phoneShortcut"), icon = doc.querySelector("#phoneBtn svg");
    if (shortcut && icon && icon.cloneNode) shortcut.prepend(icon.cloneNode(true));
    [["#smallerBtn", "Smaller text"], ["#biggerBtn", "Bigger text"], ["#flipBtn", "Flip caption"]]
      .forEach(function (row) {
        var btn = doc.querySelector(row[0]);
        if (!btn) return;
        var icon = btn.querySelector && btn.querySelector("svg");
        btn.textContent = row[1];
        if (icon) btn.prepend(icon);
        btn.classList.remove("icon");
      });
    var button = doc.querySelector("#layoutBtn");
    if (button) button.textContent = "Show camera view";
    // It belongs with sign reading, not with the caption's own tools.
    var signs = doc.querySelector("#signToggle");
    if (button && signs && signs.after) signs.after(button);
  }

  // Keep the tab order in step with the visual order every time the phone card moves.
  function arrangeLayout(doc, layout) {
    var button = doc.getElementById("layoutBtn"), more = doc.getElementById("more");
    var simple = layout === "captions";
    more.before(doc.getElementById("prefCard"));
    if (simple) more.before(doc.getElementById("phoneCard"));
    doc.querySelector(".staff .stack").appendChild(doc.querySelector(".staff .seg"));
    doc.querySelector(".card.customer .card-h").after(doc.querySelector(".card.customer .stack"));
    button.textContent = simple ? "Show camera view" : "Back to simple view";
    button.setAttribute("title", simple ? "Show experimental sign reading and camera tools" : "Hide camera tools and bring back larger captions and the phone link");
    button.setAttribute("aria-controls", "camBox prefCard");
    button.removeAttribute("aria-pressed");
  }

  // A first conversation needs a few phrases, not all of them.
  function foldPhrases(doc) {
    ["ownerPhrases", "customerPhrases"].forEach(function (id) {
      var list = doc.getElementById(id), button = doc.createElement("button");
      Array.prototype.forEach.call(list.children, function (b) {
        if (OFFICE.firstPhrases.indexOf(b.textContent) < 0) b.classList.add("extra");
      });
      button.className = "unfold";
      button.setAttribute("aria-controls", id);
      function set(open) {
        list.classList.toggle("open", open);
        button.setAttribute("aria-expanded", String(open));
        button.textContent = open ? "Fewer phrases" : "More phrases";
      }
      button.addEventListener("click", function () { set(!list.classList.contains("open")); });
      set(false);
      list.appendChild(button);
    });
  }

  // On a phone or a narrow tablet one side shows at a time. Wide screens show both and ignore this.
  function pickSide(doc) {
    var app = doc.querySelector(".app"), buttons = doc.querySelectorAll(".side-tabs button");
    function set(side) {
      app.setAttribute("data-side", side);
      Array.prototype.forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-side") === side)); });
    }
    Array.prototype.forEach.call(buttons, function (b) { b.addEventListener("click", function () { set(b.getAttribute("data-side")); }); });
    // "How would you like to talk?" is the resident's: their typing box has to be there to land in.
    doc.getElementById("prefChoices").addEventListener("click", function () { set("resident"); }, true);
    set("staff");
  }

  // The camera stays off until the person explicitly starts it.
  function revealCamera(doc, win) {
    var box = doc.getElementById("camBox");
    box.tabIndex = -1;
    box.scrollIntoView({ behavior: win.CounterScroll(), block: "start" });
    box.focus({ preventScroll: true });
  }

  function openPhone(doc, win) {
    var card = doc.getElementById("phoneCard"), more = doc.getElementById("more");
    if (more.contains(card)) more.open = true;
    if (doc.getElementById("phoneState").textContent.trim() === "off") doc.getElementById("phoneBtn").click();
    card.scrollIntoView({ behavior: win.CounterScroll(), block: "start" });
    card.focus({ preventScroll: true });
  }

  // Four quick replies stay in reach. The rest open vertically, even on a narrow phone.
  function phoneReplies(doc) {
    var button = doc.getElementById("pMore"), list = doc.getElementById("pPhrases");
    function expand(open) {
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "Fewer phrases" : "More phrases";
      list.classList.toggle("expanded", open);
      list.scrollTop = 0;
      var messages = doc.getElementById("pMsgs");
      messages.scrollTop = messages.scrollHeight;
    }
    button.addEventListener("click", function () { expand(!list.classList.contains("expanded")); });
    list.addEventListener("click", function (ev) {
      if (ev.target.tagName !== "BUTTON" || !list.classList.contains("expanded")) return;
      var restore = doc.activeElement === ev.target && ev.target.matches(":nth-child(n+5)");
      expand(false);
      if (restore) button.focus();
    });
  }

  // A phrase that still needs something ("The fee is $", "Where do I go for…") goes into the typing
  // box. This line under the box says what to do next. An empty phrase takes the line away.
  var SEND_NAMES = { ownerInput: "Show to resident", customerInput: "Show to staff", pInput: "Send" };
  function hintFor(phrase, send) {
    var what = /\$$/.test(phrase) ? "Add the amount" : /come back on/i.test(phrase) ? "Add the day"
      : /go for/i.test(phrase) ? "Add what you need" : "Finish the sentence";
    return what + ", then tap " + send + ".";
  }
  function fillHint(doc, inputId, phrase) {
    var input = doc.getElementById(inputId);
    if (!input) return;
    var line = doc.getElementById(inputId + "-hint");
    if (!line) {
      if (!phrase) return;
      line = doc.createElement("p");
      line.id = inputId + "-hint";
      line.className = "note fill-hint";
      line.setAttribute("role", "status");
      input.parentNode.parentNode.insertBefore(line, input.parentNode.nextSibling);
      input.setAttribute("aria-describedby", line.id);
      input.addEventListener("input", function () { if (!input.value) line.textContent = ""; });
    }
    line.textContent = phrase ? hintFor(phrase, SEND_NAMES[inputId] || "Show") : "";
  }

  // Shrinks a long caption (and its translation) until it fits the box. The two earlier captions
  // give up their room before the newest one gets small. If it still doesn't fit, the box scrolls.
  function fitCaption(doc) {
    var box = doc.getElementById("display");
    if (!box) return 1;
    var fit = 1;
    var tooTall = function () { return box.scrollHeight > box.clientHeight + 1; };
    box.style.setProperty("--fit", "1");
    box.classList.remove("fit-noearlier");
    while (fit > 0.35 && tooTall()) {
      if (fit < 0.8 && !box.classList.contains("fit-noearlier")) { box.classList.add("fit-noearlier"); continue; }
      fit = Math.round(fit * 90) / 100;
      box.style.setProperty("--fit", String(fit));
    }
    return fit;
  }

  // On a wide screen, a message can arrive while someone has scrolled down: go back up, so the
  // staff phrases are on screen with the caption. Not while someone else is part-way through typing.
  // On a narrow screen the caption sticks to the top and the page stays where it is.
  function showStaff(doc, win, text) {
    if (!win.matchMedia || !win.matchMedia("(min-width: 901px)").matches) return;
    var list = doc.getElementById("ownerPhrases"), caption = doc.getElementById("display");
    if (!list || !caption) return;
    var box = list.getBoundingClientRect();
    if (box.top >= caption.getBoundingClientRect().bottom - 1 && box.bottom <= win.innerHeight + 1) return;
    var typing = doc.activeElement;
    var draft = typing && /^(INPUT|TEXTAREA)$/.test(typing.tagName) ? String(typing.value || "").trim() : "";
    if (draft && draft !== text) return;
    win.scrollTo(0, 0);
  }

  // Refits the caption whenever its words, the text size or the window change. Also tells the
  // styles how tall the top bar is, and how much of a phone screen the keyboard leaves.
  function watchCaption(doc, win) {
    var box = doc.getElementById("display"), root = doc.documentElement, view = win.visualViewport;
    if (!box || !win.MutationObserver) return;
    function set(name, value) { if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value); }
    function measure() {
      var bar = doc.querySelector("header.bar");
      if (bar && bar.offsetHeight) set("--office-top", bar.offsetHeight + "px");
      if (view) set("--vvh", Math.round(view.height) + "px");
      fitCaption(doc);
    }
    var seen = new win.MutationObserver(measure);
    seen.observe(box, { childList: true, characterData: true, subtree: true });
    seen.observe(root, { attributes: true, attributeFilter: ["style"] });
    seen.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    win.addEventListener("resize", measure);
    if (view) view.addEventListener("resize", function () {
      measure();
      var typing = doc.activeElement;   // the keyboard opened: keep the typing box on screen
      if (typing && /^(INPUT|TEXTAREA)$/.test(typing.tagName)) typing.scrollIntoView({ block: "nearest" });
    });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
    measure();
  }

  root.CounterPlaces = { readPlace: readPlace, OFFICE: OFFICE, officeWords: officeWords, applyOfficePage: applyOfficePage,
    arrangeLayout: arrangeLayout, foldPhrases: foldPhrases, pickSide: pickSide, revealCamera: revealCamera, openPhone: openPhone, phoneReplies: phoneReplies, fitCaption: fitCaption, showStaff: showStaff,
    watchCaption: watchCaption, hintFor: hintFor, fillHint: fillHint };
})(typeof globalThis !== "undefined" ? globalThis : this);
