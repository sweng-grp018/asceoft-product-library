"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import type { ActionResult } from "@/lib/action-result";
import type { Match } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { SelectCombobox } from "@/components/ui/select-combobox";
import { DetectedCropThumbnail } from "@/components/detected-crop-thumbnail";
import { AnnotatedShelfPhoto } from "./annotated-shelf-photo";
import { correctMatch } from "./actions";
import {
  formatSimilarity,
  getMatchStatus,
  MATCH_STATUS_META,
  summarizeMatches,
} from "./match-status";

export type ProductChoice = { id: string; name: string; sku: string };

export function ShelfResultInspector({
  searchId,
  imageUrl,
  imageAlt,
  imageWidth,
  imageHeight,
  ariaLabel = "Shelf photo results",
  layout = "split",
  matches,
  products,
  canCorrectMatches,
  onMatchUpdated,
}: {
  searchId: string;
  imageUrl: string | null;
  imageAlt: string;
  imageWidth?: number;
  imageHeight?: number;
  ariaLabel?: string;
  layout?: "split" | "grid";
  matches: Match[];
  products: ProductChoice[];
  canCorrectMatches: boolean;
  onMatchUpdated: (updated: Match) => void;
}) {
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(matches[0]?.id ?? null);
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map());
  const summary = summarizeMatches(matches);

  useEffect(() => {
    setSelectedMatchId((current) =>
      current && matches.some((match) => match.id === current) ? current : (matches[0]?.id ?? null),
    );
  }, [searchId, matches]);

  function selectFromPhoto(matchId: string) {
    setSelectedMatchId(matchId);
    rowRefs.current.get(matchId)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div aria-label={ariaLabel} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-medium text-brand-ink">
          {summary.total
            ? `${summary.total} ${summary.total === 1 ? "item" : "items"} found`
            : "No products were found in this photo."}
        </p>
        {summary.total > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {summary.matched > 0 && (
              <Badge
                variant="outline"
                className={cn(
                  "h-6 gap-1.5 rounded-full border-transparent px-2.5 text-[11px] font-semibold tabular-nums",
                  MATCH_STATUS_META.matched.pill,
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", MATCH_STATUS_META.matched.dot)}
                />
                {summary.matched} matched
              </Badge>
            )}
            {summary.manual > 0 && (
              <Badge
                variant="outline"
                className={cn(
                  "h-6 gap-1.5 rounded-full border-transparent px-2.5 text-[11px] font-semibold tabular-nums",
                  MATCH_STATUS_META.manual.pill,
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", MATCH_STATUS_META.manual.dot)}
                />
                {summary.manual} manually set
              </Badge>
            )}
            {summary.unknown > 0 && (
              <Badge
                variant="outline"
                className={cn(
                  "h-6 gap-1.5 rounded-full border-transparent px-2.5 text-[11px] font-semibold tabular-nums",
                  MATCH_STATUS_META.unknown.pill,
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", MATCH_STATUS_META.unknown.dot)}
                />
                {summary.unknown} unknown
              </Badge>
            )}
          </div>
        )}
      </div>

      <div
        className={cn(
          layout === "grid"
            ? "flex flex-col gap-5"
            : "grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,1fr)]",
        )}
      >
        <div className={layout === "split" ? "xl:sticky xl:top-6" : undefined}>
          <AnnotatedShelfPhoto
            imageUrl={imageUrl}
            alt={imageAlt}
            matches={matches}
            selectedMatchId={selectedMatchId}
            onSelectMatch={selectFromPhoto}
          />
        </div>

        {matches.length > 0 && (
          <div
            className={cn(
              layout === "grid"
                ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                : "flex flex-col gap-3",
            )}
          >
            {matches.map((match, index) => {
              const status = getMatchStatus(match);
              const meta = MATCH_STATUS_META[status];
              const isSelected = match.id === selectedMatchId;
              const similarity = formatSimilarity(match.similarityScore);
              const crop = (
                <DetectedCropThumbnail
                  imageUrl={imageUrl}
                  boundingBox={match.boundingBox}
                  imageWidth={imageWidth}
                  imageHeight={imageHeight}
                  itemNumber={index + 1}
                />
              );
              const productDetails = match.product ? (
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <Link
                    href={`/products/${match.product.id}`}
                    className={cn(
                      "font-medium text-brand hover:underline",
                      layout === "grid" ? "wrap-anywhere" : "truncate",
                    )}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {match.product.name}
                  </Link>
                  <span className="font-mono text-ink-muted">{match.product.sku}</span>
                </div>
              ) : (
                <span className="text-ink-muted">No catalog match</span>
              );

              return (
                <section
                  key={match.id}
                  ref={(node) => {
                    if (node) rowRefs.current.set(match.id, node);
                    else rowRefs.current.delete(match.id);
                  }}
                  onClick={() => setSelectedMatchId(match.id)}
                  className={cn(
                    "flex h-full flex-col gap-3 rounded-xl border p-4 transition-colors",
                    isSelected
                      ? "border-brand bg-brand-tint/35"
                      : layout === "grid"
                        ? "border-line bg-card hover:border-brand/40"
                        : "border-line bg-background hover:border-brand/40",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums",
                          isSelected ? "bg-brand text-white" : "bg-brand-tint text-brand-ink",
                        )}
                      >
                        {index + 1}
                      </span>
                      <h3 className="font-medium text-brand-ink">Item {index + 1}</h3>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-6 gap-1.5 rounded-full border-transparent px-2.5 text-[11px] font-semibold",
                        meta.pill,
                      )}
                    >
                      <span aria-hidden className={cn("size-1.5 rounded-full", meta.dot)} />
                      {meta.label}
                    </Badge>
                  </div>

                  {layout === "grid" ? (
                    <>
                      <div className="flex items-center gap-3">
                        {crop}
                        <div className="flex min-w-0 flex-col gap-1 text-xs">
                          {similarity && (
                            <span className="font-mono font-medium text-ink-muted tabular-nums">
                              Similarity {similarity}
                            </span>
                          )}
                          {imageUrl && (
                            <span className="text-ink-muted">Click thumbnail to enlarge</span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0 text-xs">{productDetails}</div>
                      {canCorrectMatches && (
                        <div className="mt-auto">
                          <MatchChoice
                            searchId={searchId}
                            matchId={match.id}
                            productId={match.productId}
                            products={products}
                            onMatchUpdated={onMatchUpdated}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      {crop}
                      <div className="flex min-w-0 flex-1 flex-col gap-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          {productDetails}
                          {similarity && (
                            <span className="font-mono text-ink-muted tabular-nums">
                              Similarity {similarity}
                            </span>
                          )}
                        </div>

                        {canCorrectMatches && (
                          <MatchChoice
                            searchId={searchId}
                            matchId={match.id}
                            productId={match.productId}
                            products={products}
                            onMatchUpdated={onMatchUpdated}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function MatchChoice({
  searchId,
  matchId,
  productId,
  products,
  onMatchUpdated,
}: {
  searchId: string;
  matchId: string;
  productId: string | null;
  products: ProductChoice[];
  onMatchUpdated: (updated: Match) => void;
}) {
  const [selectedProductId, setSelectedProductId] = useState(productId ?? "");
  const [result, setResult] = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setSelectedProductId(productId ?? "");
  }, [productId, matchId]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(async () => {
          const response = await correctMatch(searchId, matchId, data);
          setResult(response);
          if (response.match) {
            onMatchUpdated(response.match);
          }
        });
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`match-${matchId}`}>Product</FieldLabel>
          <SelectCombobox
            id={`match-${matchId}`}
            name="productId"
            value={selectedProductId}
            onValueChange={setSelectedProductId}
            className="w-full"
            disabled={pending}
            items={[
              { label: "Unknown product", value: "" },
              ...products.map((product) => ({
                label: `${product.name} — ${product.sku}`,
                value: product.id,
              })),
            ]}
          />
        </Field>
        <FieldError>{result.error}</FieldError>
        {result.message && (
          <p role="status" className="text-xs font-medium text-status-ready-fg">
            {result.message}
          </p>
        )}
        <Button type="submit" variant="outline" size="sm" disabled={pending} className="w-fit">
          {pending ? "Saving…" : "Save product choice"}
        </Button>
      </FieldGroup>
    </form>
  );
}
