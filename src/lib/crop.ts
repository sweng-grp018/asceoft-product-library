export type CropMetrics = {
  aspectRatio: number;
  isWide: boolean;
  imgWidthPct: number;
  imgHeightPct: number;
  leftPct: number;
  topPct: number;
};

/**
 * Compute CSS percentage dimensions and offsets to display a cropped region
 * of an image inside an overflow-hidden box without canvas CORS requirements.
 */
export function computeCropMetrics(
  boundingBox: number[],
  imageWidth?: number,
  imageHeight?: number,
): CropMetrics | null {
  if (
    boundingBox.length !== 4 ||
    !imageWidth ||
    !imageHeight ||
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return null;
  }

  const [rawX1, rawY1, rawX2, rawY2] = boundingBox;
  if (
    !Number.isFinite(rawX1) ||
    !Number.isFinite(rawY1) ||
    !Number.isFinite(rawX2) ||
    !Number.isFinite(rawY2)
  ) {
    return null;
  }

  const cx1 = Math.max(0, Math.min(rawX1, imageWidth));
  const cy1 = Math.max(0, Math.min(rawY1, imageHeight));
  const cx2 = Math.max(0, Math.min(rawX2, imageWidth));
  const cy2 = Math.max(0, Math.min(rawY2, imageHeight));

  const boxW = cx2 - cx1;
  const boxH = cy2 - cy1;

  if (boxW <= 0 || boxH <= 0) {
    return null;
  }

  return {
    aspectRatio: boxW / boxH,
    isWide: boxW >= boxH,
    imgWidthPct: (imageWidth / boxW) * 100,
    imgHeightPct: (imageHeight / boxH) * 100,
    leftPct: cx1 === 0 ? 0 : -(cx1 / boxW) * 100,
    topPct: cy1 === 0 ? 0 : -(cy1 / boxH) * 100,
  };
}
