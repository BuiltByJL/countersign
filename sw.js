// Countersign offline copy (a "service worker": a small script the browser runs in the background).
// It keeps a copy of this app's own files, so a reload on bad or no wifi still opens the page:
// typing, phrase buttons, Clear and the alphabet work with no internet. Live captions, the phone
// link and the camera reader still need the internet (the page says so when they fail).
// Rules: newest file from the network first. The app page uses the saved copy when the network
// fails or takes over 4 seconds; then that tab's other files come from the saved copy too, so an
// old page never runs with new scripts. A tab with a fresh page waits for fresh files (no timer: an
// old script with a new page could break it). The saved copy is one matching set: it changes only when
// a fresh page arrives (at most once a minute) and every listed file downloads with it; if any fails, the old set stays. Only the app page (any "?layout=") and the files listed
// below are handled; everything else (other sites and pages, saving data, the back end, the big model,
// the test harness under /eval/) goes straight to the network.
var CACHE = "countersign-v6";   // change the number when the saved-file rules change; old copies are deleted
var SLOW_MS = 4000;
var scope = self.registration.scope;
var PAGE = new URL("index.html", scope).href;
// Saved at install, so a first visit is enough. tests/offline-sw.test.mjs fails if a module is missing.
// Left out on purpose: the word models in models/ (4 and 11 MB; the camera also needs outside files to run).
var SAVE_FIRST = ["./", "index.html", "models/letters-knn.json",
  "src/camera/framing-hint.js", "src/camera/sources.js", "src/ui/captions-first.js", "src/ui/places.js", "src/ui/translator.js", "src/ui/try-it.js",
  "src/signs/caption-builder.js", "src/signs/counter-signs.js", "src/signs/double-letter.js", "src/signs/hand-shape.js",
  "src/signs/knn.js", "src/signs/motion.js", "src/signs/pipeline.js", "src/signs/recognizer.js",
  "src/signs/rules.js", "src/signs/sentence.js", "src/signs/sign-log.js",
  "src/signs/sign-windows.js", "src/signs/whole-signs.js", "src/signs/word-reader.js", "src/signs/word-rule.js"];

var LISTED = SAVE_FIRST.map(function (f) { return new URL(f, scope).href; });

self.addEventListener("install", function (event) {
  self.skipWaiting();
  event.waitUntil(refreshSet(true));   // fails the install if any file fails, like addAll
});

// One save at a time, so two page loads never write two sets over each other. A save that finished
// under a minute ago is not repeated (it would only re-download the same files); after a failed one,
// page loads wait 10 seconds before trying again. On bad wifi a download can stall forever, so a save
// is given up after 30 seconds and its downloads are cancelled (it then writes nothing).
var saving = null, savedAt = 0, failedAt = 0, RESAVE_MS = 60000, RETRY_MS = 10000, SAVE_TIMEOUT_MS = 30000;
function refreshSet(force) {
  if (saving) return saving;
  var now = Date.now();
  if (!force && (now - savedAt < RESAVE_MS || now - failedAt < RETRY_MS)) return Promise.resolve();
  var stop = new AbortController();
  var limit = setTimeout(function () { stop.abort(); }, SAVE_TIMEOUT_MS);
  saving = saveSet(stop.signal).then(function () { clearTimeout(limit); saving = null; savedAt = Date.now(); },
    function (err) { clearTimeout(limit); saving = null; failedAt = Date.now(); throw err; });
  return saving;
}
// Downloads every listed file, the page too ("no-cache": checked with the server, never the
// browser's short-term copy), then saves them all at once.
function saveSet(signal) {
  return Promise.all(LISTED.map(function (u) {
    return fetch(u, { cache: "no-cache", signal: signal }).then(read(u));
  })).then(function (files) {
    if (signal && signal.aborted) throw new Error("saving gave up");   // too late: write nothing
    return caches.open(CACHE).then(function (c) {
      function write(f) { return f[1] ? c.put(f[0], new Response(f[1].body, f[1].init)) : c.delete(f[0]); }
      // If any write fails part-way (storage full), every listed file is removed instead, so the saved
      // copy is never half old, half new; pages then load from the network until a save works again.
      // (The browser cannot swap a whole set in one step, and putting old files back could fail too.)
      var failed = null;   // wait for every write to end first, so none lands after the clean-up
      return Promise.all(files.map(function (f) { return write(f).catch(function (e) { failed = failed || e; }); }))
        .then(function () {
          if (!failed) return;
          return Promise.all(LISTED.map(function (u) { return c.delete(u).catch(function () {}); }))
            .then(function () { throw failed; });
        });
    });
  });
}
// Reads a download in full as soon as it arrives. An unread download keeps its connection busy, and
// the browser allows only 6 to one server, so holding 15 open hangs the rest (found in real Chrome).
function read(u) {
  return function (res) {
    if (!res || !res.ok) throw new TypeError("not saved: " + u);
    return res.blob().then(function (b) {
      // Only the file type: the download's size and compression headers would not fit the saved copy.
      return [u, { body: b, init: { status: res.status, statusText: res.statusText,
        headers: { "Content-Type": res.headers.get("Content-Type") || "" } } }];
    });
  };
}

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf("countersign") === 0; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// The app page is one saved copy, whatever "?layout=..." it was opened with.
var APP_PAGES = [scope, PAGE];
// Tabs whose page came from the saved copy: their other files come from the saved copy too, so an
// old page never runs with new scripts. Also saved in the cache, because the browser stops and
// restarts this script when idle. (20 tabs at most.)
var TABS_KEY = new URL("saved-tabs.json?offline-copy", scope).href;
var savedTabs = [], tabsLoaded = null;
function loadTabs() {
  if (!tabsLoaded) tabsLoaded = caches.match(TABS_KEY).then(function (hit) { return hit ? hit.text() : "[]"; })
    .then(function (t) {   // stored oldest first; anything remembered since the restart goes after
      savedTabs = JSON.parse(t).filter(function (id) { return savedTabs.indexOf(id) === -1; }).concat(savedTabs);
    })
    .catch(function () {});   // broken storage: treat as no saved tabs
  return tabsLoaded;
}
function rememberSavedTab(id) {
  if (!id) return;
  loadTabs().then(function () {
    savedTabs.push(id);
    while (savedTabs.length > 20) savedTabs.shift();
    return caches.open(CACHE).then(function (c) { return c.put(TABS_KEY, new Response(JSON.stringify(savedTabs))); });
  }).catch(function () {});
}
function isSavedTab(id) {
  if (!id) return Promise.resolve(false);
  return loadTabs().then(function () { return savedTabs.indexOf(id) !== -1; });
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/eval/") !== -1) return;
  var bare = url.origin + url.pathname;
  if (req.mode === "navigate") {
    if (APP_PAGES.indexOf(bare) === -1) return;            // TRY-IT.md, /api and so on: not the app
    // The browser keeps this script awake until the save that a fresh page starts has finished.
    var saveDone;
    event.waitUntil(new Promise(function (r) { saveDone = r; }));
    event.respondWith(loadPage(req, event.resultingClientId, saveDone));
    return;
  }
  if (url.search || LISTED.indexOf(url.href) === -1) return;
  // A tab with a fresh page waits for fresh files. Falling back to an old saved file after a timer
  // could run an old script with a new page and break it, so a stalled file just keeps waiting.
  event.respondWith(isSavedTab(event.clientId).then(function (fromSaved) {
    if (fromSaved) return saved(req).then(function (hit) { return hit || fetch(req); });
    return fromNetwork(req);
  }));
});

function saved(req) {
  var key = req.mode === "navigate" ? PAGE : req;
  return caches.match(key).catch(function () { return undefined; });   // broken storage: never hang
}

// Other app files: network first; the saved copy only when the network fails. Never saved one by one.
function fromNetwork(req) {
  return fetch(req).then(function (res) { return res; }, function (err) {
    return saved(req).then(function (hit) { if (hit) return hit; throw err; });
  });
}

// An unread download keeps one of the browser's 6 connections to the server busy, so cancel it.
function cancelBody(res) {
  Promise.resolve(res && res.body).then(function (b) { return b && b.cancel && b.cancel(); }).catch(function () {});
}

// The app page: network first; the saved copy when the network fails or takes over 4 seconds.
function loadPage(req, tabId, saveDone) {
  return new Promise(function (resolve, reject) {
    var done = false;
    // Served the saved copy: nothing to wait for (a later fresh answer can still start a save).
    function useSaved(hit) { done = true; rememberSavedTab(tabId); saveDone(null); resolve(hit); }
    var timer = setTimeout(function () {
      saved(req).then(function (hit) { if (hit && !done) useSaved(hit); });
    }, SLOW_MS);
    fetch(req).then(function (res) {
      // A fresh page: save the whole set again in the background (the page itself is downloaded again
      // with "no-cache" there, so the saved page always matches the saved scripts).
      saveDone(res && res.ok && res.type === "basic" ? refreshSet(false).catch(function () {}) : null);
      if (done) { cancelBody(res); return; }   // the saved copy was served: nobody reads this one
      done = true; clearTimeout(timer); resolve(res);
    }, function (err) {
      saveDone(null);
      clearTimeout(timer);
      if (done) return;
      saved(req).then(function (hit) {
        if (done) return;
        if (hit) useSaved(hit); else { done = true; reject(err); }
      });
    });
  });
}
