"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ImagePlus, Images, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "cn";

export type ShelfPhotoOption = {
  id: string;
  url: string;
  createdAt: string;
  label: string;
};

function GalleryTileThumbnail({ url, alt }: { url: string; alt: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-lg bg-brand-tint">
      {url && url !== failedUrl ? (
        <img
          src={url}
          alt={alt}
          onError={() => setFailedUrl(url)}
          className="h-full w-full object-contain p-2"
        />
      ) : (
        <Package aria-hidden className="size-8 text-ink-muted" />
      )}
    </div>
  );
}

export function ShelfPhotoPickerDialog({
  open,
  onOpenChange,
  images,
  selectedId,
  onSelect,
  onRequestUpload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  images: ShelfPhotoOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  onRequestUpload?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100vw_-_2rem)] sm:max-w-4xl motion-reduce:animate-none">
        <DialogHeader className="pr-8">
          <DialogTitle>Choose a shelf photo</DialogTitle>
          <DialogDescription>
            Select a saved photo from your shelf gallery, or upload a new shelf photo to scan.
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[58dvh] grid-cols-1 gap-4 overflow-y-auto p-1 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => {
            const isSelected = image.id === selectedId;
            return (
              <button
                key={image.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Select shelf photo saved on ${image.label}`}
                data-image-id={image.id}
                onClick={() => {
                  onSelect(image.id);
                  onOpenChange(false);
                }}
                className={cn(
                  "group relative flex cursor-pointer flex-col gap-2.5 rounded-xl border bg-card p-3 text-left outline-none transition-colors duration-150 hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none",
                  isSelected ? "border-brand ring-2 ring-brand/25" : "border-line",
                )}
              >
                <GalleryTileThumbnail url={image.url} alt={`Shelf photo saved on ${image.label}`} />
                <div className="flex items-center justify-between gap-2">
                  <time dateTime={image.createdAt} className="truncate text-xs text-ink-muted">
                    {image.label}
                  </time>
                  {isSelected ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">
                      <Check aria-hidden className="size-3" />
                      Selected
                    </span>
                  ) : index === 0 ? (
                    <span className="shrink-0 rounded-md bg-brand-tint px-1.5 py-0.5 text-[11px] font-medium text-brand-ink">
                      Latest
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
        <DialogFooter className="sm:justify-between">
          {onRequestUpload ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onRequestUpload();
              }}
            >
              <ImagePlus data-icon="inline-start" />
              Upload new shelf photo
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href="/repository?tab=shelf">
                <Images data-icon="inline-start" />
                Upload in Photos
              </Link>
            </Button>
          )}
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
