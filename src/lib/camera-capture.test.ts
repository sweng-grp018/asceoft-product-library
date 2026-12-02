import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCapturedPhotoFilename,
  computeScaledDimensions,
  mapCameraError,
} from "./camera-capture";

test("computeScaledDimensions preserves aspect ratio and never upscales", () => {
  assert.deepEqual(computeScaledDimensions(1200, 900, 1920), { width: 1200, height: 900 });
  assert.deepEqual(computeScaledDimensions(3840, 2160, 1920), { width: 1920, height: 1080 });
  assert.deepEqual(computeScaledDimensions(1600, 3200, 1600), { width: 800, height: 1600 });
});

test("buildCapturedPhotoFilename formats clean timestamped JPEG filenames", () => {
  const date = new Date(2026, 11, 1, 15, 5, 9);
  assert.equal(buildCapturedPhotoFilename("Shelf Photo!", date), "shelf-photo-20261201-150509.jpg");
  assert.equal(buildCapturedPhotoFilename("   ", date), "captured-photo-20261201-150509.jpg");
});

test("mapCameraError translates browser camera errors into simple English", () => {
  assert.match(mapCameraError(new DOMException("Denied", "NotAllowedError")), /blocked/i);
  assert.match(mapCameraError(new DOMException("Missing", "NotFoundError")), /No camera/i);
  assert.match(mapCameraError(new DOMException("Busy", "NotReadableError")), /another app/i);
  assert.match(mapCameraError(new DOMException("Insecure", "SecurityError")), /HTTPS/i);
  assert.match(mapCameraError(new Error("Unknown")), /could not open/i);
});
