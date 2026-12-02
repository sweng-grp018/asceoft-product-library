"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Check, Images, Package, Trash2, ZoomIn } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { PhotoPreviewContent } from "@/components/photo-preview-content";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type ProductPhoto = { id: string; url: string | null };

export function ProductPhotoImage({ photo, name }: { photo: ProductPhoto; name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!photo.url || failedUrl === photo.url) {
    return (
      <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-ink-muted">
        <Package aria-hidden className="size-10" />
        <span className="text-xs">Photo unavailable</span>
      </span>
    );
  }
  return (
    <Image
      src={photo.url}
      alt={name}
      fill
      unoptimized
      className="object-contain p-3"
      onError={() => setFailedUrl(photo.url)}
    />
  );
}

export function ProductPhotoGallery({
  photos: savedPhotos,
  productName,
  emptyLabel = "No photos available",
  onDelete,
}: {
  photos: ProductPhoto[];
  productName: string;
  emptyLabel?: string;
  onDelete?: (ids: string[]) => Promise<{ deletedIds: string[]; error?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const emptyRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const photos = savedPhotos.filter((photo) => !deletedIds.includes(photo.id));
  const selection = selectedIds.filter((id) => photos.some((photo) => photo.id === id));

  useEffect(() => {
    if (selecting) cancelRef.current?.focus();
    else selectRef.current?.focus();
  }, [selecting]);

  function cancelSelection() {
    setSelecting(false);
    setSelectedIds([]);
  }

  async function deleteSelection() {
    if (!onDelete || !selection.length || deleting) return;
    setDeleting(true);
    try {
      const result = await onDelete(selection);
      setDeletedIds((current) => [...current, ...result.deletedIds]);
      setSelectedIds((current) => current.filter((id) => !result.deletedIds.includes(id)));
      if (result.deletedIds.length) {
        setMessage(
          `${result.deletedIds.length} ${result.deletedIds.length === 1 ? "photo" : "photos"} deleted.`,
        );
      }
      if (!result.error) cancelSelection();
      return { error: result.error };
    } catch {
      return { error: "We could not delete the selected photos. Please try again." };
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (deleting) return;
        setOpen(value);
        cancelSelection();
        setMessage("");
      }}
    >
      {photos.length ? (
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label={`View ${photos.length} product ${photos.length === 1 ? "photo" : "photos"} for ${productName}`}
            className="group flex w-full cursor-pointer flex-col gap-3 rounded-xl p-3 text-left outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-brand-tint motion-reduce:transition-none"
          >
            <span className="relative block w-full pb-4 pr-4 pt-1">
              {photos.length > 1 && (
                <>
                  {photos.length > 2 && (
                    <span
                      aria-hidden
                      className="absolute inset-0 left-4 top-4 overflow-hidden rounded-xl border border-line bg-background"
                    >
                      <ProductPhotoImage photo={photos[2]} name="" />
                    </span>
                  )}
                  <span
                    aria-hidden
                    className="absolute inset-0 bottom-2 left-2 right-2 top-2 overflow-hidden rounded-xl border border-line bg-background"
                  >
                    <ProductPhotoImage photo={photos[1]} name="" />
                  </span>
                </>
              )}
              <span className="relative block aspect-[4/3] overflow-hidden rounded-xl border border-line bg-background">
                <ProductPhotoImage photo={photos[0]} name={productName} />
              </span>
            </span>
            <span className="flex w-full items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium text-brand">
                <ZoomIn aria-hidden className="size-4" />
                View photos
              </span>
              {photos.length > 1 && (
                <Badge variant="secondary">
                  <Images aria-hidden className="size-3" />
                  {photos.length} photos
                </Badge>
              )}
            </span>
          </button>
        </DialogTrigger>
      ) : (
        <div
          ref={emptyRef}
          tabIndex={-1}
          className="flex h-48 flex-col items-center justify-center gap-3 rounded-xl bg-brand-tint text-ink-muted"
        >
          <Package aria-hidden className="size-12" />
          <span className="text-sm">{emptyLabel}</span>
        </div>
      )}
      <DialogContent
        ref={galleryRef}
        className="flex max-h-[85dvh] max-w-[calc(100vw_-_2rem)] flex-col sm:max-w-3xl motion-reduce:animate-none"
        showCloseButton={!deleting}
        onCloseAutoFocus={(event) => {
          if (!photos.length) {
            event.preventDefault();
            emptyRef.current?.focus();
          }
        }}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Product photos</DialogTitle>
          <DialogDescription>{productName}</DialogDescription>
        </DialogHeader>
        {onDelete && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-ink-muted">
              {selecting
                ? `${selection.length} selected`
                : message || "Select photos to delete them."}
            </p>
            {!selecting && (
              <Button
                ref={selectRef}
                type="button"
                variant="outline"
                size="sm"
                disabled={!photos.length}
                onClick={() => {
                  setSelecting(true);
                  setMessage("");
                }}
              >
                Select
              </Button>
            )}
          </div>
        )}
        <div className="min-h-0 overflow-y-auto p-1">
          {!photos.length && (
            <p className="py-8 text-center text-sm text-ink-muted">{emptyLabel}</p>
          )}
          <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 sm:grid-cols-3">
            {photos.map((photo, index) =>
              selecting ? (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`Select photo ${index + 1} of ${productName}`}
                  aria-pressed={selection.includes(photo.id)}
                  disabled={deleting}
                  onClick={() =>
                    setSelectedIds((current) =>
                      current.includes(photo.id)
                        ? current.filter((id) => id !== photo.id)
                        : [...current, photo.id],
                    )
                  }
                  className={cn(
                    "relative aspect-square cursor-pointer overflow-hidden rounded-xl border border-line bg-background outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-wait motion-reduce:transition-none",
                    selection.includes(photo.id) && "border-brand bg-brand-tint ring-2 ring-brand",
                  )}
                >
                  <ProductPhotoImage photo={photo} name={`${productName}, photo ${index + 1}`} />
                  {selection.includes(photo.id) && (
                    <span className="absolute right-2 top-2 rounded-full bg-brand p-1.5 text-brand-foreground">
                      <Check aria-hidden className="size-4" />
                    </span>
                  )}
                </button>
              ) : (
                <Dialog key={photo.id}>
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Enlarge photo ${index + 1} of ${productName}`}
                      className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-xl border border-line bg-background outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-brand-tint motion-reduce:transition-none"
                    >
                      <ProductPhotoImage
                        photo={photo}
                        name={`${productName}, photo ${index + 1}`}
                      />
                      <span className="absolute bottom-2 right-2 rounded-md bg-background p-1.5 text-brand transition-colors group-hover:bg-brand-tint">
                        <ZoomIn aria-hidden className="size-4" />
                      </span>
                    </button>
                  </DialogTrigger>
                  <PhotoPreviewContent
                    title={productName}
                    description={`Photo ${index + 1} of ${photos.length}`}
                  >
                    <ProductPhotoImage photo={photo} name={`${productName}, photo ${index + 1}`} />
                  </PhotoPreviewContent>
                </Dialog>
              ),
            )}
          </div>
        </div>
        {onDelete && (
          <DialogFooter>
            {selecting && (
              <Button
                ref={cancelRef}
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={cancelSelection}
              >
                Cancel
              </Button>
            )}
            <ConfirmActionDialog
              title={`Delete ${selection.length === 1 ? "photo" : `${selection.length} photos`}?`}
              description="The selected product photos will be permanently deleted. This cannot be undone."
              confirmLabel="Delete permanently"
              trigger={
                <Button type="button" variant="danger" disabled={!selection.length || deleting}>
                  <Trash2 data-icon="inline-start" />
                  {deleting ? "Deleting…" : "Delete"}
                </Button>
              }
              action={deleteSelection}
              onCloseAutoFocus={(event) => {
                if (!selection.length) {
                  event.preventDefault();
                  if (photos.length) selectRef.current?.focus();
                  else galleryRef.current?.focus();
                }
              }}
            />
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
