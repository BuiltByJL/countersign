// The browser's own translator (the "Translator API" in recent desktop Chrome and Edge), wrapped so a
// caption never waits on it for more than a moment. The words stay in the browser: nothing here calls
// an outside service. Checked Dec 23, 2026: developer.chrome.com/docs/ai/translator-api and MDN.
// - A language may need a download first. That starts only when someone taps the button (get).
// - The browser hides which languages it already has, so "downloadable" can also mean "already here".
// - It never says how big the download is, so the page doesn't guess.
(function (root) {
  "use strict";
  var WAIT_MS = 3000;     // then the page says there is no translation; a late one still replaces that
  var STALL_MS = 60000;   // a download with no progress for this long is given up

  // api: window.Translator, or nothing. shown(text, to): are these words still on the screen?
  // changed(): the download moved or failed, so the page should redraw its note.
  function create(o) {
    var packs = {}, job = null;
    function pack(to) { return packs[to] || (packs[to] = { state: "", tool: null, percent: 0, making: null }); }
    function pair(to, more) { return Object.assign({ sourceLanguage: "en", targetLanguage: to }, more); }

    // First answer: settles the page's promise. Any later one goes through late(). A caption that has been
    // replaced gets no answer at all, so it can't write over the new one.
    function answer(j, words, state) {
      if (j !== job) return;
      clearTimeout(j.timer);
      j.state = state;
      if (!j.answered) { j.answered = true; j.settle(words); } else if (o.shown(j.text, j.to)) j.late(words);
    }

    function run(j) {
      var p = pack(j.to);
      if (p.tool) { use(j, p); return; }
      if (p.state) { answer(j, "", p.state); return; }   // downloading, failed or none
      var ask;
      try { ask = Promise.resolve(o.api.availability(pair(j.to))); } catch (e) { ask = Promise.reject(e); }
      ask.then(function (a) {
        if (j !== job) return;
        if (a === "unavailable") { answer(j, "", "none"); return; }
        if (a !== "available") { answer(j, "", "offer"); return; }
        // One at a time, even if several captions come in while the browser gets ready.
        if (!p.making) p.making = make(j.to).then(function (tool) { p.making = null; p.tool = tool; },
          function (e) { p.making = null; throw e; });
        return p.making.then(function () { if (j === job && p.tool) use(j, p); });
      }).catch(function (e) { answer(j, "", e && e.name === "NotAllowedError" ? "offer" : "none"); });
    }

    // Always a promise, even if the browser throws straight away.
    function make(to, more) {
      try { return Promise.resolve(o.api.create(pair(to, more))); } catch (e) { return Promise.reject(e); }
    }

    function use(j, p) {
      var work;
      if (!o.shown(j.text, j.to)) return;   // cleared or replaced meanwhile: don't touch the old words
      try { work = Promise.resolve(p.tool.translate(j.text, { signal: j.stop.signal })); } catch (e) { work = Promise.reject(e); }
      work.then(function (t) {
        t = String(t || "").trim();
        answer(j, t, t ? "browser" : "none");
      }, function () {
        if (j === job) p.tool = null;   // it may be broken: ask for a new one next time
        answer(j, "", "none");
      });
    }

    function translate(text, to, late) {
      if (job) { clearTimeout(job.timer); job.stop.abort(); }
      return new Promise(function (settle) {
        var j = job = { text: text, to: to, late: late || function () {}, settle: settle, stop: new AbortController(), state: "", answered: false };
        if (!o.api) { answer(j, "", "none"); return; }
        j.timer = setTimeout(function () { answer(j, "", "slow"); }, WAIT_MS);
        run(j);
      });
    }

    // Must run inside the tap itself: browsers only allow the download then.
    function get(to) {
      var p = pack(to), stop = new AbortController(), over = false, timer;
      if (p.tool || p.state === "downloading") return;
      p.state = "downloading"; p.percent = 0;
      function redo() { if (job && job.to === to) run(job); }
      function end(state, tool) {
        if (over) return;
        over = true; clearTimeout(timer);
        p.state = state; p.tool = tool || null;
        redo();
      }
      function alive() {
        clearTimeout(timer);
        timer = setTimeout(function () { end("failed"); stop.abort(); }, STALL_MS);
      }
      alive();
      make(to, { signal: stop.signal, monitor: function (m) {
        m.addEventListener("downloadprogress", function (e) {   // loaded: 0 to 1
          if (over) return;
          p.percent = Math.max(0, Math.min(100, Math.floor((e.loaded || 0) * 100)));
          alive(); o.changed();
        });
      } }).then(function (tool) { end("", tool); },
        function (e) { end(e && e.name === "NotSupportedError" ? "none" : "failed"); });
      redo();
    }

    // What to say under this caption: "", "offer", "downloading", "failed", "browser", "slow" or "none".
    function state(text, to) { return job && job.text === text && job.to === to ? job.state : ""; }
    function percent(to) { return pack(to).percent; }
    function clear() {
      var previous = job;
      job = null;
      if (previous) { clearTimeout(previous.timer); previous.stop.abort(); }
    }
    return { clear: clear, translate: translate, get: get, state: state, percent: percent };
  }

  root.CounterTranslator = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
