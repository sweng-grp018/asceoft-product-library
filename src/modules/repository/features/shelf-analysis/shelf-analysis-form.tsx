"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Images, LoaderCircle, Package, ScanSearch, X } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CameraCapture } from "@/components/camera-capture";
import { IMAGE_MAX_BYTES } from "@/lib/image";
import { uploadPhoto } from "../photo-upload/upload-photo";
import { PhotoUploadForm } from "../photo-upload/photo-upload-form";
import { analyzeSelectedShelf, correctMatch } from "./actions";
import { DetectedCropThumbnail } from "@/components/detected-crop-thumbnail";
import { ShelfPhotoPickerDialog, type ShelfPhotoOption } from "./shelf-photo-picker-dialog";

type ProductChoice = { id: string; name: string; sku: string };

function SelectedShelfThumbnail({ url, alt }: { url: string; alt: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-brand-tint">
      {url && url !== failedUrl ? (
        <img
          src={url}
          alt={alt}
          onError={() => setFailedUrl(url)}
          className="h-full w-full object-contain p-1"
        />
      ) : (
        <Package aria-hidden className="size-6 text-ink-muted" />
      )}
    </div>
  );
}

function formatSimilarity(similarity: number): string {
  const clamped = Math.max(0, Math.min(1, similarity));
  return `${(clamped * 100).toFixed(1)}% similarity`;
}

export function ShelfAnalysisForm({
  images,
  products,
  canCorrectMatches,
  initialImageId,
}: {
  images: ShelfPhotoOption[];
  products: ProductChoice[];
  canCorrectMatches: boolean;
  initialImageId?: string;
}) {
  const router = useRouter();
  const [capturedPhotos, setCapturedPhotos] = useState<ShelfPhotoOption[]>([]);
  const [selectedImageId, setSelectedImageId] = useState(
    () =>
      (initialImageId && images.some((image) => image.id === initialImageId)
        ? initialImageId
        : images[0]?.id) ?? "",
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadingCapture, setUploadingCapture] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [, startAnalysis] = useTransition();
  const [result, submit, pending] = useActionState(analyzeSelectedShelf, {});
  const { searchId, matches } = result;
  const capturedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = capturedUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  const allImages = useMemo(() => {
    const seen = new Set<string>();
    const combined: ShelfPhotoOption[] = [];
    for (const item of [...capturedPhotos, ...images]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined;
  }, [capturedPhotos, images]);

  const busy = pending || uploadingCapture;
  const selectedImage = allImages.find((image) => image.id === selectedImageId) ?? allImages[0];
  const analyzedImage = result.imageId
    ? allImages.find((image) => image.id === result.imageId)
    : undefined;
  const resultImageUrl = result.imageUrl ?? analyzedImage?.url;

  async function handleCapturedShelfPhoto(file: File) {
    setCaptureError(null);
    setUploadingCapture(true);
    try {
      const capturedAt = new Date().toISOString();
      const saved = await uploadPhoto(file, undefined, { capturedAt });
      if (!saved.imageId) {
        throw new Error("Could not register the captured shelf photo.");
      }
      const objectUrl = URL.createObjectURL(file);
      capturedUrlsRef.current.push(objectUrl);
      const createdOption: ShelfPhotoOption = {
        id: saved.imageId,
        url: objectUrl,
        createdAt: capturedAt,
        label: "Just now",
      };
      setCapturedPhotos((prev) => [createdOption, ...prev]);
      setSelectedImageId(saved.imageId);
      setUploadOpen(false);
      const data = new FormData();
      data.set("imageId", saved.imageId);
      startAnalysis(() => {
        submit(data);
      });
      router.refresh();
    } catch (error) {
      setCaptureError(
        error instanceof Error
          ? error.message
          : "We could not save that photo. Check that it is a JPG, PNG or WebP under 10 MB, then try again.",
      );
      throw error;
    } finally {
      setUploadingCapture(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {uploadOpen && (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-page p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-brand-ink">Upload a new shelf photo</h3>
              <p className="text-xs text-ink-muted">
                JPG, PNG, or WebP up to 10 MB. Saved privately to Shelf photos and selected for
                scanning.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close shelf upload"
              onClick={() => setUploadOpen(false)}
            >
              <X aria-hidden />
            </Button>
          </div>
          <PhotoUploadForm
            inputId="search-upload-shelf-photo"
            showCamera={false}
            onSaved={(newImageId) => {
              if (newImageId) setSelectedImageId(newImageId);
              setUploadOpen(false);
            }}
          />
        </div>
      )}

      <form action={submit}>
        <input type="hidden" name="imageId" value={selectedImage?.id ?? ""} />
        <FieldGroup>
          <Field>
            <FieldLabel>Saved shelf photo</FieldLabel>
            {selectedImage ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-page p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <SelectedShelfThumbnail
                    url={selectedImage.url}
                    alt={`Selected shelf photo saved on ${selectedImage.label}`}
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium text-brand-ink">
                      {selectedImage.id === allImages[0]?.id
                        ? "Latest saved shelf photo"
                        : "Selected shelf photo"}
                    </span>
                    <time
                      dateTime={selectedImage.createdAt}
                      className="truncate text-xs text-ink-muted"
                    >
                      Saved {selectedImage.label}
                    </time>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CameraCapture
                    label="Take photo"
                    confirmLabel="Save & find products"
                    title="Take a shelf photo"
                    description="Snap a clear photo of the shelf. It will be saved to Shelf photos and searched right away."
                    maxBytes={IMAGE_MAX_BYTES}
                    maxDimension={1920}
                    filenamePrefix="shelf-photo"
                    size="default"
                    disabled={busy}
                    onCapture={handleCapturedShelfPhoto}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setPickerOpen(true)}
                  >
                    <Images data-icon="inline-start" />
                    Change photo
                  </Button>
                  {!uploadOpen && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setUploadOpen(true)}
                    >
                      <ImagePlus data-icon="inline-start" />
                      Upload new shelf photo
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <CameraCapture
                  label="Take photo"
                  confirmLabel="Save & find products"
                  title="Take a shelf photo"
                  description="Snap a clear photo of the shelf. It will be saved to Shelf photos and searched right away."
                  maxBytes={IMAGE_MAX_BYTES}
                  maxDimension={1920}
                  filenamePrefix="shelf-photo"
                  variant="brand"
                  size="default"
                  disabled={busy}
                  onCapture={handleCapturedShelfPhoto}
                />
                {!uploadOpen && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    className="w-fit"
                    onClick={() => setUploadOpen(true)}
                  >
                    <ImagePlus data-icon="inline-start" />
                    Upload new shelf photo
                  </Button>
                )}
              </div>
            )}
          </Field>
          <FieldError>{captureError ?? result.error}</FieldError>
          {uploadingCapture && (
            <p role="status" className="text-sm text-ink-muted">
              Saving shelf photo…
            </p>
          )}
          <Button
            type="submit"
            variant="brand"
            disabled={busy || !selectedImage?.id}
            className="w-fit"
          >
            {pending ? (
              <LoaderCircle data-icon="inline-start" className="animate-spin" />
            ) : (
              <ScanSearch data-icon="inline-start" />
            )}
            {pending ? "Searching photos…" : "Find products"}
          </Button>
        </FieldGroup>
      </form>

      <ShelfPhotoPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        images={allImages}
        selectedId={selectedImage?.id ?? ""}
        onSelect={setSelectedImageId}
        onRequestUpload={() => setUploadOpen(true)}
      />

      {!pending && searchId && matches && (
        <div aria-label="Shelf photo results" className="flex flex-col gap-4">
          <p role="status" className="text-sm text-ink-muted">
            {matches.length
              ? `${matches.length} ${matches.length === 1 ? "item" : "items"} found`
              : "No products were found in this photo."}
          </p>
          {matches.map((match, index) => {
            const matched = match.productId
              ? products.find((product) => product.id === match.productId)
              : undefined;
            return (
              <section
                key={match.id}
                className="flex flex-col gap-4 rounded-xl border border-line bg-card p-4 sm:flex-row sm:items-start"
              >
                <DetectedCropThumbnail
                  imageUrl={resultImageUrl}
                  boundingBox={match.boundingBox}
                  imageWidth={result.width}
                  imageHeight={result.height}
                  itemNumber={index + 1}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-medium text-brand-ink">Item {index + 1}</h2>
                    {matched && match.similarityScore !== null ? (
                      <Badge variant="secondary">{formatSimilarity(match.similarityScore)}</Badge>
                    ) : !matched ? (
                      <Badge variant="outline">Unknown product</Badge>
                    ) : null}
                  </div>
                  {canCorrectMatches ? (
                    <MatchChoice
                      searchId={searchId}
                      matchId={match.id}
                      initialProductId={match.productId}
                      products={products}
                    />
                  ) : (
                    <p className="text-sm text-ink-muted">
                      {matched ? `${matched.name} — ${matched.sku}` : "Unknown product"}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MatchChoice({
  searchId,
  matchId,
  initialProductId,
  products,
}: {
  searchId: string;
  matchId: string;
  initialProductId: string | null;
  products: ProductChoice[];
}) {
  const [result, setResult] = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(async () => setResult(await correctMatch(searchId, matchId, data)));
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`match-${matchId}`}>Product</FieldLabel>
          <NativeSelect
            id={`match-${matchId}`}
            name="productId"
            defaultValue={initialProductId ?? ""}
            className="w-full"
            disabled={pending}
          >
            <NativeSelectOption value="">Unknown product</NativeSelectOption>
            {products.map((product) => (
              <NativeSelectOption key={product.id} value={product.id}>
                {product.name} — {product.sku}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <FieldError>{result.error}</FieldError>
        {result.message && (
          <p role="status" className="text-status-ready-fg">
            {result.message}
          </p>
        )}
        <Button type="submit" variant="outline" disabled={pending} className="w-fit">
          {pending ? "Saving…" : "Save product choice"}
        </Button>
      </FieldGroup>
    </form>
  );
}
