"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Package, ScanSearch, X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { PhotoFileInput } from "@/components/photo-file-input";
import { CameraCapture } from "@/components/camera-capture";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { DetectedCropThumbnail } from "@/components/detected-crop-thumbnail";
import { PhotoPreviewContent } from "@/components/photo-preview-content";
import { searchByImage, type ImageSearchDetection, type ImageSearchState } from "./actions";
import { filterDetectionsByConfidence, parseConfidenceThreshold } from "./filter";
import { validateImageFile } from "@/lib/image";
import { MAX_SEARCH_IMAGE_BYTES } from "./limits";

type SubmittedSearchView = {
  width?: number;
  height?: number;
  detections: ImageSearchDetection[];
  submittedUrl: string;
};

function MatchThumbnail({ url, name }: { url: string | null; name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-tint">
      {url && url !== failedUrl ? (
        <Image
          src={url}
          alt={name}
          fill
          unoptimized
          className="object-contain"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <>
          <Package aria-hidden className="size-7 text-ink-muted" />
          <span className="sr-only">Photo unavailable</span>
        </>
      )}
    </span>
  );
}

function formatSimilarity(similarity: number): string {
  const clamped = Math.max(0, Math.min(1, similarity));
  return `${(clamped * 100).toFixed(1)}% similarity`;
}

function formatStatusMessage(detections: ImageSearchDetection[]): string {
  if (detections.length === 0) {
    return "No close matches. Try a clearer photo of the front of the pack.";
  }
  if (detections[0]?.source === "whole-image") {
    return "1 whole-image match (no individual products detected)";
  }
  const matchedCount = detections.filter((d) => d.product !== null).length;
  const unknownCount = detections.length - matchedCount;
  return `${detections.length} ${detections.length === 1 ? "product" : "products"} detected (${matchedCount} matched, ${unknownCount} unknown)`;
}

export function ImageSearchForm({
  enabled,
  signedIn,
  productHref = (productId) => `/search/${productId}?from=image-search`,
  title = "Search by image",
  description = "Upload a photo or take one with your camera to find matching products.",
  photoLabel = "Product photo",
  inputId = "query-photo",
}: {
  enabled: boolean;
  signedIn: boolean;
  productHref?: (productId: string) => string;
  title?: string;
  description?: string;
  photoLabel?: string;
  inputId?: string;
}) {
  const [result, setResult] = useState<ImageSearchState>({});
  const [submittedView, setSubmittedView] = useState<SubmittedSearchView | null>(null);
  const [pending, startSearch] = useTransition();
  const [ready, setReady] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const submittedUrlRef = useRef<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [minConfidenceInput, setMinConfidenceInput] = useState("80");

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (!selectedPhoto) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedPhoto);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedPhoto]);

  useEffect(() => {
    const prev = submittedUrlRef.current;
    const next = submittedView?.submittedUrl ?? null;
    if (prev && prev !== next) {
      URL.revokeObjectURL(prev);
    }
    submittedUrlRef.current = next;
  }, [submittedView]);

  useEffect(() => {
    return () => {
      if (submittedUrlRef.current) {
        URL.revokeObjectURL(submittedUrlRef.current);
        submittedUrlRef.current = null;
      }
    };
  }, []);

  function clearSubmittedView() {
    setSubmittedView(null);
    setMinConfidenceInput("80");
  }

  function selectPhotoFile(photo: File | null, syncInput: boolean) {
    const error = photo ? validateImageFile(photo, MAX_SEARCH_IMAGE_BYTES) : null;
    setFileError(error);
    setSelectedPhoto(photo && !error ? photo : null);
    setResult({});
    clearSubmittedView();

    if (syncInput && inputRef.current) {
      if (photo && !error) {
        try {
          const transfer = new DataTransfer();
          transfer.items.add(photo);
          inputRef.current.files = transfer.files;
        } catch {
          // Some restricted mobile webviews disallow assigning input.files; `selectedPhoto` state still holds the File.
        }
      } else {
        inputRef.current.value = "";
      }
    }
  }

  if (!enabled) {
    return (
      <p className="rounded-xl border border-line bg-card p-5 text-sm text-ink-muted">
        Photo search is unavailable right now. You can still search by name or product code.
      </p>
    );
  }
  if (!signedIn) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-5">
        <p className="text-sm text-ink-muted">Sign in to search with a product photo.</p>
        <Button asChild variant="outline">
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </div>
    );
  }

  const showResults =
    !pending && !result.error && submittedView !== null && Array.isArray(submittedView.detections);
  const hasOverlayBoxes =
    showResults &&
    submittedView.detections.length > 0 &&
    typeof submittedView.width === "number" &&
    submittedView.width > 0 &&
    typeof submittedView.height === "number" &&
    submittedView.height > 0;
  const trimmedFilter = minConfidenceInput.trim();
  const minThreshold = parseConfidenceThreshold(minConfidenceInput);
  const filterError =
    trimmedFilter.length > 0 && minThreshold === null
      ? "Enter a percentage between 0 and 100."
      : null;
  const filteredDetections = submittedView
    ? filterDetectionsByConfidence(submittedView.detections, minThreshold)
    : [];

  const hintId = `${inputId}-hint`;

  return (
    <div className="flex flex-col gap-5">
      <Card className="w-full border-line">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <form
            className="min-w-0"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const formPhoto = data.get("photo");
              const photo =
                selectedPhoto ??
                (formPhoto instanceof File && formPhoto.size > 0 ? formPhoto : null);
              if (photo && (!(formPhoto instanceof File) || formPhoto.size === 0)) {
                data.set("photo", photo);
              }
              const searchUrl =
                photo instanceof File && photo.size > 0 ? URL.createObjectURL(photo) : null;

              setResult({});
              clearSubmittedView();

              startSearch(async () => {
                const response = await searchByImage(data);
                if (response.error || !Array.isArray(response.detections) || !searchUrl) {
                  if (searchUrl) URL.revokeObjectURL(searchUrl);
                  setSubmittedView(null);
                  setResult(response);
                  return;
                }
                setResult(response);
                setSubmittedView({
                  width: response.width,
                  height: response.height,
                  detections: response.detections,
                  submittedUrl: searchUrl,
                });
              });
            }}
          >
            <FieldGroup>
              <Field data-invalid={Boolean(fileError || result.error)}>
                <FieldLabel htmlFor={inputId}>{photoLabel}</FieldLabel>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <PhotoFileInput
                    ref={inputRef}
                    id={inputId}
                    name="photo"
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby={hintId}
                    aria-invalid={Boolean(fileError || result.error)}
                    required={!selectedPhoto}
                    disabled={!ready || pending}
                    className="min-w-0 flex-1"
                    onChange={(event) => {
                      const photo = event.currentTarget.files?.[0] ?? null;
                      selectPhotoFile(photo, false);
                    }}
                  />
                  <CameraCapture
                    label="Take photo"
                    confirmLabel="Use photo"
                    title="Take a product photo"
                    description="Center the product or shelf in frame for clearer matches."
                    maxBytes={MAX_SEARCH_IMAGE_BYTES}
                    maxDimension={1600}
                    filenamePrefix="product-photo"
                    size="default"
                    disabled={!ready || pending}
                    onCapture={(file) => selectPhotoFile(file, true)}
                  />
                </div>
                <FieldDescription id={hintId}>JPG, PNG, or WebP up to 3 MB.</FieldDescription>
                <FieldError>{fileError ?? result.error}</FieldError>
              </Field>
              <Button
                type="submit"
                variant="brand"
                size="xl"
                className="w-fit"
                disabled={!ready || pending || Boolean(fileError)}
              >
                {pending ? (
                  <LoaderCircle data-icon="inline-start" className="animate-spin" />
                ) : (
                  <ScanSearch data-icon="inline-start" />
                )}
                {pending ? "Searching photos…" : "Find matching products"}
              </Button>
            </FieldGroup>
          </form>
          {previewUrl && (
            <div className="relative w-full sm:w-56">
              <Dialog>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    aria-label="Enlarge uploaded image"
                    className="group relative block h-44 w-full cursor-zoom-in overflow-hidden rounded-lg border border-line bg-page outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-brand-tint motion-reduce:transition-none"
                  >
                    <Image
                      src={previewUrl}
                      alt="Selected product photo"
                      fill
                      unoptimized
                      onError={() => {
                        setSelectedPhoto(null);
                        setFileError("This photo could not be opened. Choose another photo.");
                      }}
                      className="object-contain"
                    />
                    <span className="absolute bottom-2 right-2 rounded-md bg-background p-1.5 text-brand transition-colors group-hover:bg-brand-tint">
                      <ZoomIn aria-hidden className="size-4" />
                    </span>
                  </button>
                </DialogTrigger>
                <PhotoPreviewContent
                  title="Uploaded image"
                  description="Preview the photo selected for this search."
                >
                  <Image
                    src={previewUrl}
                    alt="Uploaded product photo"
                    fill
                    unoptimized
                    className="object-contain"
                  />
                </PhotoPreviewContent>
              </Dialog>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                className="absolute top-2 right-2"
                aria-label="Remove uploaded image"
                title="Remove uploaded image"
                disabled={pending}
                onClick={() => {
                  setSelectedPhoto(null);
                  setResult({});
                  clearSubmittedView();
                  setFileError(null);
                  if (inputRef.current) {
                    inputRef.current.value = "";
                    inputRef.current.focus();
                  }
                }}
              >
                <X aria-hidden />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {showResults && submittedView && (
        <section aria-label="Image search results" className="flex flex-col gap-4">
          <p role="status" className="text-sm text-ink-muted">
            {formatStatusMessage(submittedView.detections)}
          </p>

          <div className="flex w-full justify-center overflow-hidden rounded-xl border border-line bg-card">
            <div
              className="relative w-full"
              style={
                hasOverlayBoxes && submittedView.width && submittedView.height
                  ? { maxWidth: `calc(70dvh * ${submittedView.width / submittedView.height})` }
                  : undefined
              }
            >
              <img
                src={submittedView.submittedUrl}
                alt="Analyzed product photo"
                className="block h-auto w-full"
              />
              {hasOverlayBoxes && submittedView.width && submittedView.height && (
                <>
                  <svg
                    aria-hidden="true"
                    viewBox={`0 0 ${submittedView.width} ${submittedView.height}`}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    {submittedView.detections.map((det, index) => {
                      const [x1, y1, x2, y2] = det.boundingBox;
                      const rectW = Math.max(0, x2 - x1);
                      const rectH = Math.max(0, y2 - y1);
                      const isWholeImage = det.source === "whole-image";
                      const isMatched = det.product !== null && det.similarity !== null;
                      const strokeClass = isWholeImage
                        ? "stroke-sky-600"
                        : isMatched
                          ? "stroke-emerald-600"
                          : "stroke-amber-600";

                      return (
                        <rect
                          key={index}
                          x={x1}
                          y={y1}
                          width={rectW}
                          height={rectH}
                          fill="none"
                          strokeWidth={3}
                          strokeDasharray={isWholeImage ? "8 6" : undefined}
                          className={strokeClass}
                        />
                      );
                    })}
                  </svg>

                  <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                    {submittedView.detections.map((det, index) => {
                      const [x1, y1] = det.boundingBox;
                      const leftPct = Math.max(0, Math.min(95, (x1 / submittedView.width!) * 100));
                      const topPct = Math.max(0, Math.min(95, (y1 / submittedView.height!) * 100));
                      const isWholeImage = det.source === "whole-image";
                      const isMatched = det.product !== null && det.similarity !== null;

                      const badgeTone = isWholeImage
                        ? "bg-sky-700 text-white"
                        : isMatched
                          ? "bg-emerald-700 text-white"
                          : "bg-amber-800 text-white";

                      const labelText =
                        isWholeImage && det.product && det.similarity !== null
                          ? `Whole image · ${det.product.name} (${formatSimilarity(det.similarity)})`
                          : isMatched && det.product && det.similarity !== null
                            ? `#${index + 1} · ${det.product.name} (${formatSimilarity(det.similarity)})`
                            : `#${index + 1} · Unknown product`;

                      return (
                        <span
                          key={index}
                          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          className={`absolute max-w-[70%] truncate rounded px-1.5 py-0.5 text-xs font-medium shadow-sm ${badgeTone}`}
                        >
                          {labelText}
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {submittedView.detections.length > 0 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Field data-invalid={Boolean(filterError)} className="w-full max-w-xs">
                  <FieldLabel htmlFor="min-similarity-filter">
                    Minimum similarity (0–100%)
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      id="min-similarity-filter"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={minConfidenceInput}
                      aria-invalid={Boolean(filterError)}
                      onChange={(event) => setMinConfidenceInput(event.currentTarget.value)}
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>%</InputGroupText>
                      {minConfidenceInput.length > 0 && (
                        <InputGroupButton
                          aria-label="Clear minimum similarity"
                          title="Clear minimum similarity"
                          size="icon-xs"
                          onClick={() => setMinConfidenceInput("")}
                        >
                          <X aria-hidden />
                        </InputGroupButton>
                      )}
                    </InputGroupAddon>
                  </InputGroup>
                  <FieldError>{filterError}</FieldError>
                </Field>
                {minThreshold !== null && (
                  <p className="text-sm text-ink-muted">
                    Showing {filteredDetections.length} of {submittedView.detections.length}{" "}
                    {submittedView.detections.length === 1 ? "detection" : "detections"}
                  </p>
                )}
              </div>

              {filteredDetections.length > 0 ? (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredDetections.map(({ detection: det, itemNumber }) => {
                    if (det.source === "whole-image" && det.product && det.similarity !== null) {
                      return (
                        <li key={itemNumber}>
                          <Link
                            href={productHref(det.product.productId)}
                            className="flex h-full items-center gap-4 rounded-xl border border-line bg-card p-4 hover:border-brand"
                          >
                            <MatchThumbnail url={det.product.imageUrl} name={det.product.name} />
                            <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
                              <span className="w-fit rounded bg-brand-tint px-2 py-0.5 text-xs font-medium text-brand-ink">
                                Whole image
                              </span>
                              <span className="font-medium text-brand-ink">{det.product.name}</span>
                              {det.product.brand && (
                                <span className="text-sm text-ink-muted">{det.product.brand}</span>
                              )}
                              <span className="text-xs text-ink-muted">
                                Product code {det.product.sku}
                              </span>
                              <span className="text-xs font-medium text-ink-muted">
                                {formatSimilarity(det.similarity)}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    }

                    if (det.product && det.similarity !== null) {
                      return (
                        <li key={itemNumber}>
                          <div className="flex h-full flex-col gap-3 rounded-xl border border-line bg-card p-4">
                            <div className="flex items-center gap-3">
                              <DetectedCropThumbnail
                                imageUrl={submittedView.submittedUrl}
                                boundingBox={det.boundingBox}
                                imageWidth={submittedView.width}
                                imageHeight={submittedView.height}
                                itemNumber={itemNumber}
                                title={`Detected item #${itemNumber} — ${det.product.name}`}
                                description="Cropped object region from the uploaded photo."
                              />
                              <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="text-xs font-semibold text-ink-muted">
                                  #{itemNumber} · Detected crop
                                </span>
                                <span className="text-xs text-ink-muted">
                                  Click thumbnail to enlarge
                                </span>
                              </div>
                            </div>
                            <Link
                              href={productHref(det.product.productId)}
                              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-line bg-page p-2.5 transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <MatchThumbnail url={det.product.imageUrl} name={det.product.name} />
                              <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
                                <span className="font-medium text-brand-ink">
                                  {det.product.name}
                                </span>
                                {det.product.brand && (
                                  <span className="text-sm text-ink-muted">
                                    {det.product.brand}
                                  </span>
                                )}
                                <span className="text-xs text-ink-muted">
                                  Product code {det.product.sku}
                                </span>
                                <span className="text-xs font-medium text-ink-muted">
                                  {formatSimilarity(det.similarity)}
                                </span>
                              </span>
                            </Link>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={itemNumber}>
                        <div className="flex h-full items-center gap-4 rounded-xl border border-line bg-card p-4">
                          <DetectedCropThumbnail
                            imageUrl={submittedView.submittedUrl}
                            boundingBox={det.boundingBox}
                            imageWidth={submittedView.width}
                            imageHeight={submittedView.height}
                            itemNumber={itemNumber}
                            description="Cropped object region from the uploaded photo."
                          />
                          <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
                            <span className="text-xs font-semibold text-ink-muted">
                              #{itemNumber}
                            </span>
                            <span className="font-medium text-ink">Unknown product</span>
                            <span className="text-xs text-ink-muted">No close catalog match</span>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-card p-5">
                  <p className="text-sm text-ink-muted">
                    No products meet the minimum similarity of {trimmedFilter}%.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMinConfidenceInput("")}
                  >
                    Clear filter
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
