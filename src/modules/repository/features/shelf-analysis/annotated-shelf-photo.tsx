"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "cn";
import type { Match } from "@/lib/api";
import { getMatchStatus, MATCH_STATUS_META, parseBoundingBox } from "./match-status";

export function AnnotatedShelfPhoto({
  imageUrl,
  alt,
  matches,
  selectedMatchId,
  onSelectMatch,
  onDimensionsChange,
}: {
  imageUrl: string | null;
  alt: string;
  matches: Match[];
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  onDimensionsChange?: (dimensions: { width: number; height: number } | null) => void;
}) {
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);

  if (!imageUrl || failed) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-brand-tint/40 p-6 text-center">
        <ImageOff className="size-6 text-ink-muted" aria-hidden />
        <p className="text-sm font-medium text-brand-ink">Original photo is unavailable</p>
        <p className="max-w-sm text-xs text-ink-muted">
          The photo may have been removed from storage, but saved matches and manual corrections
          remain editable.
        </p>
      </div>
    );
  }

  return (
    <div className="flex justify-center rounded-xl border border-line bg-brand-tint/40 p-2">
      <div className="relative inline-block max-w-full overflow-hidden rounded-lg">
        {/* Native img gives us naturalWidth/naturalHeight for exact % box overlays on presigned URLs. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth > 0 && naturalHeight > 0) {
              const next = { width: naturalWidth, height: naturalHeight };
              setDimensions(next);
              onDimensionsChange?.(next);
            }
          }}
          onError={() => {
            setFailed(true);
            onDimensionsChange?.(null);
          }}
          className="block max-h-[460px] w-auto max-w-full object-contain select-none"
        />
        {dimensions &&
          matches.map((match, index) => {
            const box = parseBoundingBox(match.boundingBox);
            if (!box) return null;
            const [x1, y1, x2, y2] = box;
            const status = getMatchStatus(match);
            const meta = MATCH_STATUS_META[status];
            const isSelected = match.id === selectedMatchId;
            const productLabel = match.product
              ? `${match.product.name} (${match.product.sku})`
              : meta.label;
            return (
              <button
                key={match.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Item ${index + 1}: ${productLabel}`}
                onClick={() => onSelectMatch(match.id)}
                style={{
                  left: `${(x1 / dimensions.width) * 100}%`,
                  top: `${(y1 / dimensions.height) * 100}%`,
                  width: `${((x2 - x1) / dimensions.width) * 100}%`,
                  height: `${((y2 - y1) / dimensions.height) * 100}%`,
                }}
                className={cn(
                  "absolute cursor-pointer rounded-sm border-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  meta.boxBorder,
                  isSelected
                    ? "z-10 bg-brand/15 ring-2 ring-brand ring-offset-1"
                    : "bg-transparent hover:bg-brand/10",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0 left-0 inline-flex size-5 items-center justify-center rounded-br-sm text-[11px] font-semibold tabular-nums shadow-xs",
                    isSelected ? "bg-brand text-white" : meta.boxBadge,
                  )}
                >
                  {index + 1}
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
