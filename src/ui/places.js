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
        "please talk. i'll read the captions": "请说话，我会看字幕",
        "where do i go for…": "……在哪里办？"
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
        "please talk. i'll read the captions": "Hable, por favor. Leeré los subtítulos",
        "where do i go for…": "¿Adónde voy para…?"
      }
    },
    labels: {
      owner:    { en: "Staff says:", es: "El personal dice:", zh: "工作人员说：" },
      customer: { en: "Resident says:", es: "El residente dice:", zh: "居民说：" },
      signed:   { en: "Resident signed:", es: "El residente dijo en señas:", zh: "居民打手语：" },
      signing:  { en: "Resident is still signing…", es: "El residente sigue haciendo señas…", zh: "居民还在打手语…" }
    }
  };

  // "How would you like to talk?" is asked in the shop too, so the shop gets the words the office has for it.
  function talkWords(dict) {
    ["i'd like to type on my phone", "i'd like to type here", "can we write on paper, please?", "please talk. i'll read the captions"].forEach(function (said) {
      dict.zh[said] = OFFICE.dict.zh[said];
      dict.es[said] = OFFICE.dict.es[said];
    });
  }

  // The set lines with a gap, for phrases someone finishes by typing. "~" is where the added words go.
  // Money stays as typed. Days of the week, and words the page has, are put into the language; anything
  // else stays in quotation marks exactly as typed, so nobody takes it for a translation.
  // Written with AI help. Nobody has checked them.
  var GAPS = [
    { start: "The fee is $", kind: "money", es: "La tarifa es de $~", zh: "费用是 $~" },
    { start: "Total is $", kind: "money", es: "El total es $~", zh: "总共 $~" },
    { start: "Please come back on ", kind: "day", es: "Por favor, vuelva el ~", zh: "请在~再来" },
    { start: "Where do I go for ", es: "¿Adónde voy para ~?", zh: "~在哪里办？" },
    { start: "Where is ", es: "¿Dónde está ~?", zh: "~在哪里？" },
    { start: "Do you have ", es: "¿Tiene ~?", zh: "有没有~？" },
    { start: "I'm looking for ", es: "Busco ~", zh: "我在找~" }
  ];
  var DAYS = {
    es: { monday: "lunes", tuesday: "martes", wednesday: "miércoles", thursday: "jueves", friday: "viernes", saturday: "sábado", sunday: "domingo" },
    zh: { monday: "星期一", tuesday: "星期二", wednesday: "星期三", thursday: "星期四", friday: "星期五", saturday: "星期六", sunday: "星期日" }
  };
  // The filled-in line, or null when no set line fits. dict: the page's words in that language.
  function fillGap(text, lang, dict) {
    var said = String(text || "").trim();
    for (var i = 0; i < GAPS.length; i++) {
      var g = GAPS[i];
      if (said.slice(0, g.start.length).toLowerCase() !== g.start.toLowerCase() || !g[lang]) continue;
      var added = said.slice(g.start.length).trim().replace(/[.?!]+$/, ""), low = added.toLowerCase();
      if (!added) return null;
      if (g.kind === "money") return /^\d[\d,]*(\.\d+)?$/.test(added) ? g[lang].replace("~", function () { return added; }) : null;
      var known = DAYS[lang][low] || (dict && dict[low]);
      // 1/5 is January 5 here and May 1 in much of the world: leave a date like that to the English line.
      if (g.kind === "day" && !known && /\d\s*[\/.-]\s*\d/.test(added)) return null;
      var words = known ? (lang === "es" ? known.toLowerCase() : known) : lang === "es" ? "«" + added + "»" : "“" + added + "”";
      return g[lang].replace("~", function () { return words; });
    }
    return null;
  }

  // Shop wording to office wording, for text on the page and messages the scripts write.
  // "counter words" (what the sign reader knows) stays as it is.
  var SWAPS = [
    [/\bCustomer\b/g, "Resident"],
    [/\bcustomer\b/g, "resident"],
    [/\bThe counter ended\b/g, "The office ended"],
    [/\bthe counter screen\b/g, "the office screen"],
    [/\b(at|to|across) the counter\b/gi, "$1 the window"]
  ];
  function officeWords(text) {
    return SWAPS.reduce(function (t, s) { return t.replace(s[0], s[1]); }, String(text));
  }

  // Lines that need more than a word swap: [selector, what to set, office wording].
  var PAGE = [
    ["meta[name=theme-color][media*=dark]", "content", "#ffffff"],   // the office stays light
    [".tagline", "textContent", "Captions and texting for Deaf residents at a town office"],
    ["#ownerSend", "textContent", "Show to resident"],
    ["#customerSend", "textContent", "Show to staff"],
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
  }

  // A first conversation needs a few phrases, not all of them.
  var SHOP_FIRST = ["Yes", "No", "One moment, please", "Over there", "Total is $", "Cash or card?",
    "Hello", "Where is…", "How much is this?", "Do you have…", "I'm looking for…", "Can you write it down?"];
  function foldPhrases(doc) {
    var first = doc.body && doc.body.classList.contains("office") ? OFFICE.firstPhrases : SHOP_FIRST;
    ["ownerPhrases", "customerPhrases"].forEach(function (id) {
      var list = doc.getElementById(id), button = doc.createElement("button");
      Array.prototype.forEach.call(list.children, function (b) {
        if (first.indexOf(b.textContent) < 0) b.classList.add("extra");
      });
      button.className = "unfold";
      button.setAttribute("aria-controls", id);
      function set(open) {
        list.classList.toggle("open", open);
        button.setAttribute("aria-expanded", String(open));
        button.textContent = open ? "Fewer phrases" : "More phrases";
      }
      // Opening goes to the first phrase that was hidden: past it, a keyboard would skip them all.
      button.addEventListener("click", function () {
        var open = !list.classList.contains("open");
        set(open);
        if (open && list.querySelector) list.querySelector(".extra").focus();
      });
      button.fold = function () { set(false); };
      set(false);
      list.appendChild(button);
      // On a narrow screen it sits by the button above the phrases, so it is never half under the typing row.
      var head = doc.querySelector && doc.querySelector(id === "ownerPhrases" ? ".staff .side-h" : ".app > .customer .side-h");
      var narrow = head && doc.defaultView.matchMedia("(max-width: 900px)");
      if (!narrow) return;
      function seat() { (narrow.matches ? head : list).appendChild(button); }
      narrow.addEventListener("change", seat);
      seat();
    });
  }

  // On a phone or a narrow tablet one side shows at a time. Wide screens show both and ignore this.
  function pickSide(doc) {
    var app = doc.querySelector(".app"), buttons = doc.querySelectorAll(".side-tabs button");
    function set(side) {
      app.setAttribute("data-side", side);
      Array.prototype.forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-side") === side)); });
    }
    Array.prototype.forEach.call(buttons, function (b) { b.addEventListener("click", function () {
      set(b.getAttribute("data-side"));
      // The tabs stay on screen, so they can be tapped from far down the page: show that side's top.
      var side = doc.querySelector(".app > ." + b.getAttribute("data-side"));
      if (side.getBoundingClientRect().top < b.getBoundingClientRect().bottom - 8) side.scrollIntoView({ block: "start" });
      // On a sideways phone the note about an interpreter would be just below the screen.
      var note = doc.getElementById("interpreterStep");
      if (note && !note.hidden && side.contains(note)) note.scrollIntoView({ block: "nearest" });
    }); });
    // A tap on a person's half of the opening panel goes to their side too.
    Array.prototype.forEach.call(doc.querySelectorAll("#sides > div"), function (half, i) {
      half.addEventListener("click", function () {
        set(i ? "customer" : "staff");
        if (!narrow()) doc.getElementById(i ? "customerInput" : "ownerInput").focus();   // on a phone that would bring up the keyboard
      });
    });
    doc.getElementById("skipToCustomer").addEventListener("click", function (ev) {
      ev.preventDefault();
      set("customer");
      doc.querySelector("#customerPhrases button:not(.extra)").focus();
    });
    function narrow() { return doc.defaultView.matchMedia("(max-width: 900px)").matches; }
    // "How would you like to talk?" is the resident's: their typing box has to be there to land in.
    doc.getElementById("prefChoices").addEventListener("click", function () { set("customer"); }, true);
    set("staff");
  }

  // Back to the words and the staff side. Not while someone is part-way through typing.
  function backToTalk(doc, win) {
    var typing = doc.activeElement;
    if (typing && /^(INPUT|TEXTAREA)$/.test(typing.tagName) && String(typing.value || "").trim()) return;
    doc.querySelector('.side-tabs [data-side="staff"]').click();
    win.scrollTo(0, 0);
  }

  // Keep this API for older pages during an update. The current page does this inline.
  // For Clear: an emptied box still gives its words back to undo and redo (Cmd+Z, Cmd+Shift+Z).
  // A new box in its place has nothing to give back.
  function forgetTyping(doc, ids) {
    ids.forEach(function (id) {
      var box = doc.getElementById(id), fresh = box.cloneNode(false);
      fresh.value = "";
      box.replaceWith(fresh);
    });
  }

  // For Clear: the page as the next person should find it.
  function freshStart(doc, win) {
    Array.prototype.forEach.call(doc.querySelectorAll(".unfold"), function (b) { b.fold(); });
    doc.getElementById("more").open = false;
    doc.querySelector('.side-tabs [data-side="staff"]').click();
    win.scrollTo(0, 0);
  }

  // The camera stays off until the person explicitly starts it.
  function revealCamera(doc, win) {
    var box = doc.getElementById("camBox");
    box.tabIndex = -1;
    (doc.getElementById("signs") || box).scrollIntoView({ behavior: win.CounterScroll(), block: "start" });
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
  // box. This line over the box says what to do next. An empty phrase takes the line away.
  var SEND_BUTTONS = { ownerInput: "ownerSend", customerInput: "customerSend", pInput: "pSend" };
  function hintFor(phrase, send) {
    var what = /\$$/.test(phrase) ? "Add the amount" : /come back on/i.test(phrase) ? "Add the day"
      : /go for/i.test(phrase) ? "Add what you need" : "Finish the sentence";
    return what + ", then tap " + send + ".";
  }
  function sendName(doc, inputId) {
    var button = doc.getElementById(SEND_BUTTONS[inputId]);
    return (button && button.textContent.trim()) || "Show";
  }
  // The phrase someone tapped but never finished ("The fee is $" and nothing after it), or null.
  function unfinished(text, phrases) {
    function bare(t) { return String(t || "").toLowerCase().replace(/[\s.…$?!]+$/, ""); }
    return (phrases || []).filter(function (p) { return /[…$]$/.test(p) && bare(p) === bare(text); })[0] || null;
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
      input.parentNode.insertBefore(line, input);   // in the typing row, so it is on screen whenever the box is
      input.setAttribute("aria-describedby", line.id);
      input.parentNode.addEventListener("input", function (ev) { if (ev.target.id === inputId && !ev.target.value) line.textContent = ""; });
    }
    line.textContent = phrase ? hintFor(phrase, sendName(doc, inputId)) : "";
  }

  // Whose turn it is, in words on that person's side ("Your turn"). who: "staff", "customer" or "".
  function setTurn(doc, who) {
    Array.prototype.forEach.call(doc.querySelectorAll("[data-turn]"), function (el) { el.hidden = el.getAttribute("data-turn") !== who; });
  }

  // Spanish or Chinese under each phrase button, from the page's own list. tag "" takes it away.
  function secondWords(list, tag, dict) {
    if (!list) return;
    Array.prototype.forEach.call(list.children, function (button) {
      if (button.classList.contains("unfold")) return;
      var old = button.querySelector(".second");
      if (old) old.remove();
      var said = button.getAttribute("data-say") || button.textContent;
      var words = tag && dict && dict[said.toLowerCase().trim().replace(/[!.]+$/, "")];
      if (!words) return;
      var line = button.ownerDocument.createElement("span");
      line.className = "second";
      line.lang = tag;
      line.textContent = words;
      button.appendChild(line);
    });
  }
  // Said where those words show: nobody who speaks the language has read them.
  var UNCHECKED = { es: ["Nadie ha revisado este español.", "Nobody has checked this Spanish."],
    "zh-Hans": ["没有人检查过这些中文。", "Nobody has checked this Chinese."] };
  // On the big panel, and in the demo's, it is two words, so the message stays big.
  var UNCHECKED_SHORT = { es: ["Sin revisar.", "Not checked."], "zh-Hans": ["未经检查。", "Not checked."] };
  function uncheckedNote(doc, tag) {
    Array.prototype.forEach.call(doc.querySelectorAll(".unchecked"), function (el) {
      el.textContent = "";
      el.hidden = !UNCHECKED[tag];
      if (!el.hidden) bothWays(doc, el, tag, (el.matches("#zhMark, .try-mark") ? UNCHECKED_SHORT : UNCHECKED)[tag]);
    });
  }
  // The short mark for one translated message on the resident's phone. It belongs to those words, so it
  // stays with them whatever language is picked later.
  function uncheckedMark(doc, el, tag) { bothWays(doc, el, tag, UNCHECKED_SHORT[tag]); }
  // words: in the picked language, then in English, each marked so a screen reader uses the right voice.
  function bothWays(doc, el, tag, words) {
    el.textContent = "";
    [tag, "en"].forEach(function (l, i) {
      var part = doc.createElement("span");
      part.lang = l;
      part.textContent = (i ? " " : "") + words[i];
      el.appendChild(part);
    });
  }

  // "More" lists only what is in it right now.
  function moreLabel(doc) {
    var more = doc.getElementById("more"), signs = !doc.body.classList.contains("signing-hidden");
    more.querySelector("summary span").textContent = "Conversation, notes, read aloud" + (signs ? ", sign reader settings" : "");
  }

  // Gives a long caption (and its translation) the largest size that fits the box. The two earlier
  // captions give up their room before the newest one gets small. If it still doesn't fit, the box scrolls.
  function fitCaption(doc) {
    var box = doc.getElementById("display");
    if (!box) return 1;
    function fits(fit) { box.style.setProperty("--fit", String(fit)); return box.scrollHeight <= box.clientHeight; }   // not even 1 pixel over: a panel that scrolls is one more stop for the Tab key
    box.classList.remove("fit-noearlier");
    if (fits(1)) return 1;
    var low = 0.8, high = 1;
    if (!fits(low)) {
      box.classList.add("fit-noearlier");
      if (fits(1)) return 1;
      low = 0.35;
      if (!fits(low)) {
        // Too long: let it scroll. Unless there is a translation and smaller words, down to 16 pixels, keep both in sight.
        var least = doc.getElementById("zh").textContent ? low * Math.min(1, 16 / wordSize(doc)) : low;
        if (least === low || !fits(least)) { fits(low); return low; }
        high = low;
        low = least;
      }
    }
    for (var i = 0; i < 8; i++) {
      var middle = (low + high) / 2;
      if (fits(middle)) low = middle; else high = middle;
    }
    low = Math.floor(low * 100) / 100;
    fits(low);
    return low;
  }

  var LARGEST = 7;   // rem: where Bigger stops
  // How large the words are right now, in pixels.
  function wordSize(doc) { return parseFloat(doc.defaultView.getComputedStyle(doc.getElementById("message")).fontSize); }
  // Bigger is greyed out when no larger size fits these words.
  function markBigger(doc) {
    var box = doc.getElementById("display"), button = doc.getElementById("biggerBtn"), now = wordSize(doc);
    box.style.setProperty("--msg-size", LARGEST + "rem");
    fitCaption(doc);
    var most = wordSize(doc);
    box.style.removeProperty("--msg-size");
    fitCaption(doc);
    button.setAttribute("aria-disabled", String(most < now + 1));
  }

  // On a wide screen, a message can arrive while someone has scrolled down: go back up, so the
  // staff phrases are on screen with the caption. Not while someone else is part-way through typing.
  // On a narrow screen the caption sticks to the top and the page stays where it is.
  function showStaff(doc, win, text) {
    if (!win.matchMedia || !win.matchMedia("(min-width: 901px)").matches) return;
    var list = doc.getElementById("ownerPhrases"), caption = doc.getElementById("display");
    if (!list || !caption) return;
    // Nor may the caption or the staff heading, stuck under it, cover them or the interpreter note above them.
    var note = doc.getElementById("interpreterStep"), heading = doc.getElementById("listenBtn");
    var top = (note && !note.hidden ? note : list).getBoundingClientRect().top;
    var covered = Math.max(0, caption.getBoundingClientRect().bottom, heading ? heading.getBoundingClientRect().bottom : 0);
    if (top >= covered - 1 && list.getBoundingClientRect().bottom <= win.innerHeight + 1) return;
    var typing = doc.activeElement;
    var draft = typing && /^(INPUT|TEXTAREA)$/.test(typing.tagName) ? String(typing.value || "").trim() : "";
    if (draft && draft !== text) return;
    win.scrollTo(0, 0);
  }

  // Refits the caption whenever its words, the text size or the window change. Also tells the
  // styles how tall the top bar is, and how much of a phone screen the keyboard leaves.
  function watchCaption(doc, win) {
    var box = doc.getElementById("display"), live = doc.getElementById("interim"), root = doc.documentElement, view = win.visualViewport;
    if (!box || !win.MutationObserver) return;
    function set(name, value) { if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value); }
    // How much room something takes under the panel while the page scrolls. 0 if it scrolls away.
    function stuck(css) {
      var el = doc.querySelector(css);
      return el && win.getComputedStyle(el).position === "sticky" ? el.offsetHeight : 0;
    }
    var title = doc.querySelector("header.bar h1");
    function measure() {
      // Page zoom narrows the viewport. Text-only zoom can instead enlarge the 18px mobile title.
      if (title) root.classList.toggle("large-type", parseFloat(win.getComputedStyle(title).fontSize) > 22);
      var bar = doc.querySelector("header.bar");
      if (bar && bar.offsetHeight) set("--office-top", bar.offsetHeight + "px");
      if (view) set("--vvh", Math.round(view.height) + "px");
      set("--tabs", stuck(".side-tabs") + "px");
      set("--side-head", stuck(".app > .customer .side-h") + "px");
      fitCaption(doc);
      if (live && live.textContent) box.scrollTop = box.scrollHeight;   // words still being spoken: keep the newest in sight
      else markBigger(doc);
      markMore();
    }
    // Too long for the panel even at the smallest size: say so with an arrow, until its end is in sight.
    function markMore() {
      var words = doc.getElementById("message").textContent || (live && live.textContent);
      box.classList.toggle("more-below", !!words && box.scrollHeight - box.clientHeight - box.scrollTop > 6);
    }
    box.addEventListener("scroll", markMore);
    var seen = new win.MutationObserver(measure);
    seen.observe(box, { childList: true, characterData: true, subtree: true });
    seen.observe(root, { attributes: true, attributeFilter: ["style"] });
    seen.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    if (title && win.ResizeObserver) new win.ResizeObserver(measure).observe(title);
    win.addEventListener("resize", measure);
    if (view) view.addEventListener("resize", function () {
      measure();
      var typing = doc.activeElement;   // the keyboard opened: keep the typing box on screen
      if (typing && /^(INPUT|TEXTAREA)$/.test(typing.tagName)) typing.scrollIntoView({ block: "nearest" });
    });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
    measure();
  }

  root.CounterPlaces = { visitVersion: 1, readPlace: readPlace, OFFICE: OFFICE, talkWords: talkWords, officeWords: officeWords, applyOfficePage: applyOfficePage,
    foldPhrases: foldPhrases, pickSide: pickSide, backToTalk: backToTalk, freshStart: freshStart, forgetTyping: forgetTyping, revealCamera: revealCamera, openPhone: openPhone, phoneReplies: phoneReplies, fitCaption: fitCaption, wordSize: wordSize, LARGEST: LARGEST, showStaff: showStaff,
    watchCaption: watchCaption, hintFor: hintFor, fillHint: fillHint,
    fillGap: fillGap, unfinished: unfinished, setTurn: setTurn, secondWords: secondWords, uncheckedNote: uncheckedNote, uncheckedMark: uncheckedMark, moreLabel: moreLabel };
})(typeof globalThis !== "undefined" ? globalThis : this);
