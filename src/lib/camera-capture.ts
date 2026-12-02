import { IMAGE_MAX_BYTES, IMAGE_MIME_TYPES } from "./image";

export type CaptureOptions = {
  maxBytes?: number;
  maxDimension?: number;
  filenamePrefix?: string;
};

const ACCEPTED_MIME_TYPES = new Set<string>(IMAGE_MIME_TYPES);
const JPEG_QUALITIES = [0.88, 0.78, 0.68, 0.55] as const;

/**
 * Scales `width` and `height` proportionally so the longest side never exceeds
 * `maxDimension`. Never upscales images that are already smaller.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Builds a timestamped JPEG filename such as `shelf-photo-20261201-153507.jpg`. */
export function buildCapturedPhotoFilename(prefix: string, now = new Date()): string {
  const cleanPrefix =
    prefix
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "captured-photo";

  const pad = (value: number) => String(value).padStart(2, "0");
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${cleanPrefix}-${datePart}-${timePart}.jpg`;
}

/** Maps browser MediaDevices errors into clear, actionable English messages. */
export function mapCameraError(error: unknown): string {
  const name =
    error instanceof Error || (typeof error === "object" && error !== null && "name" in error)
      ? String((error as { name?: unknown }).name ?? "")
      : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera access was blocked. Allow camera permission in your browser settings, or open your device camera below.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found on this device. You can still upload a saved photo or use your device camera.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your camera is being used by another app. Close the other app and try again.";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "The requested camera lens is unavailable on this device. Try switching cameras or using your device camera.";
    case "SecurityError":
      return "Live camera preview requires a secure HTTPS connection. Use your device camera below instead.";
    default:
      return "We could not open the camera preview. Try again or use your device camera below.";
  }
}

/** Returns true when live in-page `getUserMedia` capture is available in this browser context. */
export function canUseLiveCamera(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode captured photo."));
      },
      "image/jpeg",
      quality,
    );
  });
}

async function encodeSourceWithinBudget(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  options: CaptureOptions,
): Promise<File> {
  const maxBytes = options.maxBytes ?? IMAGE_MAX_BYTES;
  const initialMaxDimension = options.maxDimension ?? 1920;
  const filename = buildCapturedPhotoFilename(options.filenamePrefix ?? "captured-photo");

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context is unavailable.");

  // Try progressive quality steps first, then step down resolution if needed to fit `maxBytes`.
  const dimensionSteps = [
    initialMaxDimension,
    Math.round(initialMaxDimension * 0.75),
    Math.round(initialMaxDimension * 0.55),
  ];

  let lastBlob: Blob | null = null;
  for (const dimensionLimit of dimensionSteps) {
    const { width, height } = computeScaledDimensions(sourceWidth, sourceHeight, dimensionLimit);
    canvas.width = width;
    canvas.height = height;
    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);

    for (const quality of JPEG_QUALITIES) {
      const blob = await canvasToJpegBlob(canvas, quality);
      lastBlob = blob;
      if (blob.size <= maxBytes) {
        return new File([blob], filename, { type: "image/jpeg", lastModified: Date.now() });
      }
    }
  }

  if (!lastBlob) throw new Error("Could not encode captured photo.");
  return new File([lastBlob], filename, { type: "image/jpeg", lastModified: Date.now() });
}

/** Captures the current frame from a live `<video>` element into a compressed JPEG `File`. */
export async function captureVideoFrameToFile(
  video: HTMLVideoElement,
  options: CaptureOptions = {},
): Promise<File> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    throw new Error("The camera is still starting. Wait a moment and try again.");
  }
  return encodeSourceWithinBudget(video, width, height, options);
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode captured photo."));
    image.src = url;
  });
}

/**
 * Ensures a photo returned from a native `<input capture="environment">` picker
 * is in an accepted MIME type and within `maxBytes`.
 */
export async function normalizeCapturedFile(
  file: File,
  options: CaptureOptions = {},
): Promise<File> {
  const maxBytes = options.maxBytes ?? IMAGE_MAX_BYTES;
  if (ACCEPTED_MIME_TYPES.has(file.type) && file.size > 0 && file.size <= maxBytes) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(objectUrl);
    if (!image.naturalWidth || !image.naturalHeight) return file;
    return await encodeSourceWithinBudget(image, image.naturalWidth, image.naturalHeight, options);
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
