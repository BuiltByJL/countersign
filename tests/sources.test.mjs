import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SourceError, SOURCE_MESSAGES, SOURCE_CODES, sourceErrorFrom, cameraProblem, fileKind,
  openCamera, openVideoFile, openImageFile
} from "../src/camera/sources.js";

const named = (name) => Object.assign(new Error(name), { name });

test("every error code has one plain message that says what to do next", () => {
  assert.deepEqual(SOURCE_CODES.sort(),
    ["bad-file", "busy", "denied", "insecure", "no-camera", "play-failed", "unsupported"]);
  for (const code of SOURCE_CODES) {
    const text = SOURCE_MESSAGES[code];
    assert.ok(text.length > 20 && text.length < 200, code);
    assert.ok(!/ [-–—] /.test(text), code + " uses a dash as punctuation");
    assert.ok(!/landmark|model|pipeline|error/i.test(text), code + " uses jargon");
    assert.match(text, /\.$/, code);
  }
  assert.match(SOURCE_MESSAGES.denied, /lock icon/);
});

test("camera errors map to the right code", () => {
  const cases = {
    NotAllowedError: "denied", PermissionDeniedError: "denied", SecurityError: "denied",
    NotFoundError: "no-camera", DevicesNotFoundError: "no-camera", OverconstrainedError: "no-camera",
    NotReadableError: "busy", TrackStartError: "busy", AbortError: "busy",
    TypeError: "unsupported", SomethingNew: "busy"
  };
  for (const [name, code] of Object.entries(cases)) {
    const err = sourceErrorFrom(named(name), "camera");
    assert.ok(err instanceof SourceError);
    assert.equal(err.code, code, name);
    assert.equal(err.message, SOURCE_MESSAGES[code]);
  }
  assert.equal(sourceErrorFrom(null).code, "busy");
  assert.equal(sourceErrorFrom(undefined, "camera").code, "busy");
});

test("file and playback errors map to bad-file and play-failed", () => {
  assert.equal(sourceErrorFrom(named("NotAllowedError"), "play").code, "play-failed");
  assert.equal(sourceErrorFrom(named("AbortError"), "play").code, "play-failed");
  assert.equal(sourceErrorFrom(named("NotSupportedError"), "play").code, "bad-file");
  assert.equal(sourceErrorFrom(named("EncodingError"), "file").code, "bad-file");
  assert.equal(sourceErrorFrom({ type: "error" }, "file").code, "bad-file");
});

test("a SourceError passes through unchanged", () => {
  const err = new SourceError("denied");
  assert.equal(sourceErrorFrom(err, "file"), err);
  assert.equal(new SourceError("made-up").code, "busy");
});

test("cameraProblem spots an insecure page and a browser with no camera support", () => {
  const md = { getUserMedia: async () => ({}) };
  assert.equal(cameraProblem({ secure: false, mediaDevices: md }), "insecure");
  assert.equal(cameraProblem({ secure: true }), "unsupported");
  assert.equal(cameraProblem({ secure: true, mediaDevices: {} }), "unsupported");
  assert.equal(cameraProblem({ secure: true, mediaDevices: md }), null);
  assert.equal(cameraProblem({ secure: undefined, mediaDevices: md }), null);
});

test("fileKind reads the type, then the name", () => {
  assert.equal(fileKind({ type: "video/mp4", name: "a.mp4" }), "video");
  assert.equal(fileKind({ type: "image/jpeg", name: "a.jpg" }), "image");
  assert.equal(fileKind({ type: "application/pdf", name: "a.jpg" }), null);
  assert.equal(fileKind({ type: "", name: "Clip.MOV" }), "video");
  assert.equal(fileKind({ type: "", name: "hand.png" }), "image");
  assert.equal(fileKind({ type: "", name: "notes.txt" }), null);
  assert.equal(fileKind(null), null);
});

test("openCamera rejects with a named code and stops the camera if playback fails", async () => {
  await assert.rejects(openCamera({}, { secure: false, mediaDevices: { getUserMedia() {} } }), { code: "insecure" });
  await assert.rejects(openCamera({}, { secure: true, mediaDevices: undefined }), { code: "unsupported" });
  const refuse = (name) => ({ getUserMedia: async () => { throw named(name); } });
  await assert.rejects(openCamera({}, { secure: true, mediaDevices: refuse("NotAllowedError") }), { code: "denied" });
  await assert.rejects(openCamera({}, { secure: true, mediaDevices: refuse("NotFoundError") }), { code: "no-camera" });
  await assert.rejects(openCamera({}, { secure: true, mediaDevices: refuse("NotReadableError") }), { code: "busy" });

  let stopped = 0;
  const stream = { getTracks: () => [{ stop: () => stopped++ }] };
  const md = { getUserMedia: async (c) => { assert.equal(c.video.facingMode, "environment"); return stream; } };
  const noPlay = { play: async () => { throw named("NotAllowedError"); } };
  await assert.rejects(openCamera(noPlay, { facing: "environment", secure: true, mediaDevices: md }), { code: "play-failed" });
  assert.equal(stopped, 1);
  assert.equal(noPlay.srcObject, null);

  const video = { play: async () => {} };
  const source = await openCamera(video, { facing: "environment", secure: true, mediaDevices: md });
  assert.equal(video.srcObject, stream);
  source.stop();
  assert.equal(stopped, 2);
  assert.equal(video.srcObject, null);
});

test("file openers refuse files that are not a video or a photo", async () => {
  await assert.rejects(openVideoFile({}, { type: "image/png", name: "a.png" }), { code: "bad-file" });
  await assert.rejects(openImageFile({}, { type: "video/mp4", name: "a.mp4" }), { code: "bad-file" });
  await assert.rejects(openImageFile({}, { type: "text/plain", name: "a.txt" }), { code: "bad-file" });
});
