"use client";

import { useActionState, useState, useTransition } from "react";
import { Images, LoaderCircle, Package, ScanSearch } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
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
}: {
  images: ShelfPhotoOption[];
  products: ProductChoice[];
  canCorrectMatches: boolean;
}) {
  const [selectedImageId, setSelectedImageId] = useState(images[0]?.id ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [result, submit, pending] = useActionState(analyzeSelectedShelf, {});
  const { searchId, matches } = result;

  const selectedImage = images.find((image) => image.id === selectedImageId) ?? images[0];
  const analyzedImage = result.imageId
    ? images.find((image) => image.id === result.imageId)
    : undefined;
  const resultImageUrl = result.imageUrl ?? analyzedImage?.url;

  return (
    <div className="flex flex-col gap-5">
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
                      {selectedImage.id === images[0]?.id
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
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setPickerOpen(true)}
                >
                  <Images data-icon="inline-start" />
                  Change photo
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                className="w-fit"
                onClick={() => setPickerOpen(true)}
              >
                <Images data-icon="inline-start" />
                Choose from Photos
              </Button>
            )}
          </Field>
          <FieldError>{result.error}</FieldError>
          <Button
            type="submit"
            variant="brand"
            disabled={pending || !selectedImage?.id}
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
        images={images}
        selectedId={selectedImage?.id ?? ""}
        onSelect={setSelectedImageId}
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
