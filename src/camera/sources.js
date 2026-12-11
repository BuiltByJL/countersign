// Where the picture comes from: the camera, a video file, or a photo.
// Each opener puts the picture into a <video> or <img> on the page and returns { stop() }.
// Every failure becomes a SourceError with a short code and one plain-English message,
// so the page can say exactly what went wrong and what to do next.
//
// Browser objects (navigator, document, URL) are only touched inside the functions,
// so this file also loads in Node for the tests.

export const SOURCE_MESSAGES = {
  insecure: "The camera only works on a secure page. Open this page with an https address, then tap Start again.",
  unsupported: "This browser cannot use a camera here. Try a recent Chrome, Safari or Edge, or use a video or a photo instead.",
  denied: "The camera is blocked for this page. Tap the lock icon in the address bar, allow the camera, then tap Start again.",
  "no-camera": "No camera was found. Check that one is connected and turned on, or switch between the front and back camera, then tap Start again.",
  busy: "The camera could not start. Another app may be using it. Close that app, then tap Start again.",
  "bad-file": "That file could not be opened. Pick a photo (JPG or PNG) or a video (MP4 or WebM).",
  "play-failed": "The video would not play. Tap Start again, or pick another file."
};

export const SOURCE_CODES = Object.keys(SOURCE_MESSAGES);

export class SourceError extends Error {
  constructor(code, cause) {
    super(SOURCE_MESSAGES[code] || SOURCE_MESSAGES.busy);
    this.name = "SourceError";
    this.code = SOURCE_MESSAGES[code] ? code : "busy";
    if (cause !== undefined) this.cause = cause;
  }
}

// Turn any error from the browser into a SourceError.
// context: "camera" (asking for the camera), "play" (starting playback), "file" (opening a file).
export function sourceErrorFrom(error, context = "camera") {
  if (error instanceof SourceError) return error;
  const name = (error && error.name) || "";
  if (context === "file") return new SourceError("bad-file", error);
  if (context === "play") {
    return new SourceError(name === "NotSupportedError" ? "bad-file" : "play-failed", error);
  }
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return new SourceError("denied", error);
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return new SourceError("no-camera", error);
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return new SourceError("busy", error);
    case "TypeError":
      return new SourceError("unsupported", error);
    default:
      return new SourceError("busy", error);
  }
}

// Can this page use a camera at all? Returns an error code or null.
// secure: window.isSecureContext (undefined counts as fine, so Node and old browsers are not blocked here).
export function cameraProblem({ secure, mediaDevices } = {}) {
  if (secure === false) return "insecure";
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") return "unsupported";
  return null;
}

// "video", "image" or null, from the file's type or, if the browser gave none, its name.
export function fileKind(file) {
  if (!file) return null;
  const type = String(file.type || "").toLowerCase();
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("image/")) return "image";
  if (type) return null;
  const ext = (String(file.name || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1];
  if (["mp4", "webm", "mov", "m4v", "ogv"].includes(ext)) return "video";
  if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif", "heic"].includes(ext)) return "image";
  return null;
}

async function playOrFail(videoEl, onFail) {
  try {
    await videoEl.play();
  } catch (e) {
    onFail();
    throw sourceErrorFrom(e, "play");
  }
}

export async function openCamera(videoEl, {
  facing = "user",
  secure = globalThis.isSecureContext,
  mediaDevices = globalThis.navigator ? globalThis.navigator.mediaDevices : undefined
} = {}) {
  const problem = cameraProblem({ secure, mediaDevices });
  if (problem) throw new SourceError(problem);
  let stream;
  try {
    stream = await mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
  } catch (e) {
    throw sourceErrorFrom(e, "camera");
  }
  const stop = () => {
    stream.getTracks().forEach((track) => track.stop());
    if (videoEl.srcObject === stream) videoEl.srcObject = null;
  };
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.srcObject = stream;
  await playOrFail(videoEl, stop);
  return { stop };
}

function waitFor(el, okEvent) {
  return new Promise((resolve, reject) => {
    const done = (fn, arg) => {
      el.removeEventListener(okEvent, onOk);
      el.removeEventListener("error", onError);
      fn(arg);
    };
    const onOk = () => done(resolve);
    const onError = (e) => done(reject, e);
    el.addEventListener(okEvent, onOk);
    el.addEventListener("error", onError);
  });
}

export async function openVideoFile(videoEl, file) {
  if (fileKind(file) !== "video") throw new SourceError("bad-file");
  const url = URL.createObjectURL(file);
  const stop = () => {
    try { videoEl.pause(); } catch (e) { /* already stopped */ }
    videoEl.removeAttribute("src");
    try { videoEl.load(); } catch (e) { /* nothing loaded */ }
    URL.revokeObjectURL(url);
  };
  videoEl.srcObject = null;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.loop = false;
  const loaded = waitFor(videoEl, "loadeddata");
  videoEl.src = url;
  try {
    await loaded;
  } catch (e) {
    stop();
    throw sourceErrorFrom(e, "file");
  }
  await playOrFail(videoEl, stop);
  return { stop };
}

export async function openImageFile(imgEl, file) {
  if (fileKind(file) !== "image") throw new SourceError("bad-file");
  const url = URL.createObjectURL(file);
  const stop = () => {
    imgEl.removeAttribute("src");
    URL.revokeObjectURL(url);
  };
  const loaded = waitFor(imgEl, "load");
  imgEl.src = url;
  try {
    await loaded;
    // decode() can wait forever in a tab that is not being drawn, so give it 1.5 seconds at most.
    // The picture is already loaded by then, which is all the tracker needs.
    if (typeof imgEl.decode === "function") {
      let timer;
      await Promise.race([imgEl.decode(), new Promise((ok) => { timer = setTimeout(ok, 1500); })]).finally(() => clearTimeout(timer));
    }
    if (!imgEl.naturalWidth) throw new Error("empty image");
  } catch (e) {
    stop();
    throw sourceErrorFrom(e, "file");
  }
  return { stop };
}
