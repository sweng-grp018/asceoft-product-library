"use client";

import { useState } from "react";
import { Package, ZoomIn } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { computeCropMetrics, type CropMetrics } from "@/lib/crop";

function CroppedImageFrame({
  imageUrl,
  alt,
  metrics,
  onError,
}: {
  imageUrl: string;
  alt: string;
  metrics: CropMetrics;
  onError: () => void;
}) {
  return (
    <div
      className="relative overflow-hidden rounded"
      style={
        metrics.isWide
          ? { width: "100%", aspectRatio: metrics.aspectRatio }
          : { height: "100%", aspectRatio: metrics.aspectRatio }
      }
    >
      <img
        src={imageUrl}
        alt={alt}
        onError={onError}
        className="pointer-events-none absolute max-w-none"
        style={{
          width: `${metrics.imgWidthPct}%`,
          height: `${metrics.imgHeightPct}%`,
          left: `${metrics.leftPct}%`,
          top: `${metrics.topPct}%`,
        }}
      />
    </div>
  );
}

export function DetectedCropThumbnail({
  imageUrl,
  boundingBox,
  imageWidth,
  imageHeight,
  itemNumber,
  title = `Detected item ${itemNumber}`,
  description = "Cropped object region from the analyzed shelf photo.",
}: {
  imageUrl: string | null | undefined;
  boundingBox: number[];
  imageWidth?: number;
  imageHeight?: number;
  itemNumber: number;
  title?: string;
  description?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const metrics = computeCropMetrics(boundingBox, imageWidth, imageHeight);
  const canRender = Boolean(imageUrl && imageUrl !== failedUrl && metrics);

  if (!canRender || !imageUrl || !metrics) {
    return (
      <div className="flex size-20 shrink-0 items-center justify-center rounded-lg border border-line bg-brand-tint sm:size-24">
        <Package aria-hidden className="size-7 text-ink-muted" />
        <span className="sr-only">Crop unavailable</span>
      </div>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Enlarge detected item ${itemNumber} crop`}
          className="group relative flex size-20 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded-lg border border-line bg-brand-tint p-1.5 outline-none transition-colors duration-150 hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:size-24"
        >
          <CroppedImageFrame
            imageUrl={imageUrl}
            alt={`Detected item ${itemNumber}`}
            metrics={metrics}
            onError={() => setFailedUrl(imageUrl)}
          />
          <span className="absolute right-1 bottom-1 rounded bg-background/90 p-1 text-brand shadow-xs transition-colors group-hover:bg-background">
            <ZoomIn aria-hidden className="size-3.5" />
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100vw_-_2rem)] sm:max-w-2xl motion-reduce:animate-none">
        <DialogHeader className="pr-8">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex h-[55dvh] items-center justify-center overflow-hidden rounded-lg border border-line bg-brand-tint p-4">
          <CroppedImageFrame
            imageUrl={imageUrl}
            alt={`Enlarged crop of detected item ${itemNumber}`}
            metrics={metrics}
            onError={() => setFailedUrl(imageUrl)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
