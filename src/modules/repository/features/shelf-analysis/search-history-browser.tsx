"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageOff } from "lucide-react";
import { cn } from "cn";
import type { Match, SearchHistoryEntry } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  photoLibraryHref,
  type SearchHistoryKindFilter,
  type SearchHistoryScope,
} from "../photo-library/photo-library-location";
import { summarizeMatches } from "./match-status";
import { ShelfResultInspector, type ProductChoice } from "./shelf-result-inspector";

type HistoryFilter = "all" | "needs_review" | "manual";

const searchDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

function formatSearchDate(value: string) {
  return searchDate.format(new Date(value));
}

function emptyHistoryCopy(kind: SearchHistoryKindFilter, scope: SearchHistoryScope) {
  if (kind === "product") {
    return {
      title: "No recent product searches",
      description:
        scope === "all"
          ? "No staff product photo lookups have been recorded yet."
          : "Run Quick photo lookup or Search by image to inspect matches and review history here.",
    };
  }
  if (kind === "shelf") {
    return {
      title: "No recent shelf searches",
      description:
        scope === "all"
          ? "No staff shelf-photo searches have been recorded yet."
          : "Run Find products on a saved shelf photo to inspect matches and save corrections here.",
    };
  }
  return {
    title: "No recent searches",
    description:
      scope === "all"
        ? "No staff photo searches have been recorded yet."
        : "Scan a shelf photo or run Quick photo lookup to inspect matches and review history here.",
  };
}

export function SearchHistoryBrowser({
  initialSearches,
  products,
  isAdmin,
  canCorrectMatches,
  scope,
  kind,
  serverInferenceEnabled,
  onScanShelf,
  onQuickLookup,
}: {
  initialSearches: SearchHistoryEntry[];
  products: ProductChoice[];
  isAdmin: boolean;
  canCorrectMatches: boolean;
  scope: SearchHistoryScope;
  kind: SearchHistoryKindFilter;
  serverInferenceEnabled: boolean;
  onScanShelf?: () => void;
  onQuickLookup?: () => void;
}) {
  const router = useRouter();
  const [searches, setSearches] = useState<SearchHistoryEntry[]>(initialSearches);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [activeKind, setActiveKind] = useState<SearchHistoryKindFilter>(kind);
  const [selectedId, setSelectedId] = useState<string | null>(initialSearches[0]?.id ?? null);
  const [isNavigating, startNavTransition] = useTransition();

  useEffect(() => {
    setSearches(initialSearches);
    setSelectedId((current) =>
      current && initialSearches.some((entry) => entry.id === current)
        ? current
        : (initialSearches[0]?.id ?? null),
    );
  }, [initialSearches]);

  useEffect(() => {
    setActiveKind(kind);
  }, [kind]);

  function navigateHistory(nextScope: SearchHistoryScope, nextKind: SearchHistoryKindFilter) {
    setActiveKind(nextKind);
    startNavTransition(() => {
      router.push(
        photoLibraryHref("search", {
          mode: "history",
          scope: nextScope,
          kind: nextKind,
        }),
        { scroll: false },
      );
    });
  }

  const filteredSearches = useMemo(() => {
    return searches.filter((entry) => {
      if (filter === "all") return true;
      const summary = summarizeMatches(entry.matches);
      return filter === "needs_review" ? summary.unknown > 0 : summary.manual > 0;
    });
  }, [searches, filter]);

  const selectedSearch =
    filteredSearches.find((entry) => entry.id === selectedId) ?? filteredSearches[0] ?? null;

  function handleMatchUpdated(searchId: string, updated: Match) {
    setSearches((current) =>
      current.map((entry) =>
        entry.id === searchId
          ? {
              ...entry,
              matches: entry.matches.map((item) => (item.id === updated.id ? updated : item)),
            }
          : entry,
      ),
    );
  }

  const showToolbar = searches.length > 0 || activeKind !== "all" || scope === "all";
  const emptyCopy = emptyHistoryCopy(activeKind, scope);

  return (
    <div className="flex flex-col gap-5">
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              aria-label="Filter by search type"
              value={activeKind}
              onValueChange={(value) => {
                if (!value || value === activeKind) return;
                navigateHistory(scope, value as SearchHistoryKindFilter);
              }}
            >
              <ToggleGroupItem value="all">All types</ToggleGroupItem>
              <ToggleGroupItem value="shelf">Shelf searches</ToggleGroupItem>
              <ToggleGroupItem value="product">Product searches</ToggleGroupItem>
            </ToggleGroup>

            {searches.length > 0 && (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                spacing={0}
                aria-label="Filter by match status"
                value={filter}
                onValueChange={(value) => {
                  if (value) setFilter(value as HistoryFilter);
                }}
              >
                <ToggleGroupItem value="all">All ({searches.length})</ToggleGroupItem>
                <ToggleGroupItem value="needs_review">Needs review</ToggleGroupItem>
                <ToggleGroupItem value="manual">Manually set</ToggleGroupItem>
              </ToggleGroup>
            )}
          </div>

          {isAdmin && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              aria-label="Search owner scope"
              value={scope}
              onValueChange={(value) => {
                if (!value || value === scope) return;
                navigateHistory(value === "all" ? "all" : "mine", activeKind);
              }}
            >
              <ToggleGroupItem value="mine">My searches</ToggleGroupItem>
              <ToggleGroupItem value="all">All staff</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
      )}

      {searches.length === 0 ? (
        <Card className={cn("border-line transition-opacity", isNavigating && "opacity-70")}>
          <CardHeader>
            <CardTitle>{emptyCopy.title}</CardTitle>
            <CardDescription>{emptyCopy.description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            {activeKind !== "all" && (
              <Button variant="outline" onClick={() => navigateHistory(scope, "all")}>
                Show all types
              </Button>
            )}
            {isAdmin && scope === "all" && (
              <Button variant="outline" onClick={() => navigateHistory("mine", activeKind)}>
                View my searches
              </Button>
            )}
            {activeKind !== "product" &&
              (serverInferenceEnabled && onScanShelf ? (
                <Button variant="outline" onClick={onScanShelf}>
                  Scan a shelf photo
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link
                    href={
                      serverInferenceEnabled
                        ? photoLibraryHref("search", { mode: "shelf" })
                        : photoLibraryHref("shelf")
                    }
                  >
                    {serverInferenceEnabled ? "Scan a shelf photo" : "View shelf photos"}
                  </Link>
                </Button>
              ))}
            {activeKind !== "shelf" && serverInferenceEnabled && onQuickLookup && (
              <Button variant="outline" onClick={onQuickLookup}>
                Quick photo lookup
              </Button>
            )}
          </CardContent>
        </Card>
      ) : filteredSearches.length === 0 ? (
        <Card className="border-line">
          <CardHeader>
            <CardTitle>No searches match this filter</CardTitle>
            <CardDescription>
              Try switching back to all statuses to review the rest of your history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
              Show all statuses
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div
          className={cn(
            "grid items-start gap-6 transition-opacity lg:grid-cols-[320px_1fr]",
            isNavigating && "opacity-70",
          )}
        >
          <div
            role="list"
            aria-label="Recent searches"
            className="flex max-h-[680px] flex-col gap-2.5 overflow-y-auto pr-1"
          >
            {filteredSearches.map((entry) => {
              const summary = summarizeMatches(entry.matches);
              const active = entry.id === selectedSearch?.id;
              const isProduct = entry.kind === "PRODUCT";
              const dateLabel = formatSearchDate(entry.createdAt);
              const details = [
                `${summary.total} ${summary.total === 1 ? "item" : "items"}`,
                summary.manual > 0 ? `${summary.manual} manually set` : null,
                summary.unknown > 0 ? `${summary.unknown} unknown` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="listitem"
                  aria-current={active ? "true" : undefined}
                  onClick={() => setSelectedId(entry.id)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand",
                    active
                      ? "border-brand bg-brand-tint/50"
                      : "border-line bg-card hover:border-brand/40",
                  )}
                >
                  {entry.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={entry.imageUrl}
                      alt=""
                      className="size-14 shrink-0 rounded-lg border border-line bg-brand-tint object-cover"
                    />
                  ) : (
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-line bg-brand-tint/40 text-ink-muted">
                      <ImageOff className="size-4" aria-hidden />
                    </span>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <time
                        dateTime={entry.createdAt}
                        className="truncate text-sm font-medium text-brand-ink"
                      >
                        {dateLabel}
                      </time>
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 rounded-full px-2 text-[10px] font-semibold",
                          isProduct
                            ? "border-brand/25 bg-brand-tint text-brand-ink"
                            : "border-line bg-status-pending-bg text-status-pending-fg",
                        )}
                      >
                        {isProduct ? "Product" : "Shelf"}
                      </Badge>
                    </div>
                    {scope === "all" && (
                      <span className="truncate text-xs text-ink-muted">
                        {entry.user?.name ?? "Removed staff account"}
                      </span>
                    )}
                    <span className="truncate text-xs text-ink-muted tabular-nums">{details}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedSearch && (
            <Card className="border-line">
              <CardHeader>
                <CardTitle>
                  {selectedSearch.kind === "PRODUCT" ? "Product search" : "Shelf search"} from{" "}
                  {formatSearchDate(selectedSearch.createdAt)}
                </CardTitle>
                <CardDescription>
                  {scope === "all" && selectedSearch.user
                    ? `Checked by ${selectedSearch.user.name}. Select a box or item below to review or update its product.`
                    : "Select a box on the photo or an item below to review or update its product."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ShelfResultInspector
                  searchId={selectedSearch.id}
                  imageUrl={selectedSearch.imageUrl}
                  imageAlt={`${selectedSearch.kind === "PRODUCT" ? "Product photo" : "Shelf photo"} searched on ${formatSearchDate(selectedSearch.createdAt)}`}
                  ariaLabel="Saved search results"
                  matches={selectedSearch.matches}
                  products={products}
                  canCorrectMatches={canCorrectMatches}
                  onMatchUpdated={(updated) => handleMatchUpdated(selectedSearch.id, updated)}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
