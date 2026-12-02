import type { ImageSearchDetection } from "./actions";

export type IndexedDetection = {
  detection: ImageSearchDetection;
  itemNumber: number;
};

/**
 * Parses a percentage string (0-100) into a normalized 0-1 similarity threshold.
 * Returns null when the input is empty or invalid.
 */
export function parseConfidenceThreshold(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }

  return value / 100;
}

/**
 * Filters detections by minimum match similarity while preserving each item's
 * original 1-based detection number for matching against the annotated image.
 */
export function filterDetectionsByConfidence(
  detections: ImageSearchDetection[],
  minThreshold: number | null,
): IndexedDetection[] {
  const indexed = detections.map((detection, index) => ({
    detection,
    itemNumber: index + 1,
  }));

  if (minThreshold === null) {
    return indexed;
  }

  return indexed.filter(
    ({ detection }) =>
      detection.product !== null &&
      detection.similarity !== null &&
      detection.similarity >= minThreshold,
  );
}
