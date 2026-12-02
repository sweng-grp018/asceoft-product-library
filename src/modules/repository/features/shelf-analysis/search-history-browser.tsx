"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageOff } from "lucide-react";
import { cn } from "cn";
import type { Match, SearchHistoryEntry } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { photoLibraryHref } from "../photo-library/photo-library-location";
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

export function SearchHistoryBrowser({
  initialSearches,
  products,
  isAdmin,
  canCorrectMatches,
  scope,
  serverInferenceEnabled,
  onScanShelf,
}: {
  initialSearches: SearchHistoryEntry[];
  products: ProductChoice[];
  isAdmin: boolean;
  canCorrectMatches: boolean;
  scope: "mine" | "all";
  serverInferenceEnabled: boolean;
  onScanShelf?: () => void;
}) {
  const router = useRouter();
  const [searches, setSearches] = useState<SearchHistoryEntry[]>(initialSearches);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialSearches[0]?.id ?? null);

  useEffect(() => {
    setSearches(initialSearches);
    setSelectedId((current) =>
      current && initialSearches.some((entry) => entry.id === current)
        ? current
        : (initialSearches[0]?.id ?? null),
    );
  }, [initialSearches]);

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

  if (searches.length === 0) {
    return (
      <Card className="border-line">
        <CardHeader>
          <CardTitle>No recent shelf searches</CardTitle>
          <CardDescription>
            {scope === "all"
              ? "No staff shelf-photo searches have been recorded yet."
              : "Run Find products on a saved shelf photo to inspect matches and save corrections here."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {isAdmin && scope === "all" && (
            <Button
              variant="outline"
              onClick={() =>
                router.push(photoLibraryHref("search", { mode: "history" }), { scroll: false })
              }
            >
              View my searches
            </Button>
          )}
          {serverInferenceEnabled && onScanShelf ? (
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
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Filter searches"
          value={filter}
          onValueChange={(value) => {
            if (value) setFilter(value as HistoryFilter);
          }}
        >
          <ToggleGroupItem value="all">All ({searches.length})</ToggleGroupItem>
          <ToggleGroupItem value="needs_review">Needs review</ToggleGroupItem>
          <ToggleGroupItem value="manual">Manually set</ToggleGroupItem>
        </ToggleGroup>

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
              router.push(
                photoLibraryHref("search", {
                  mode: "history",
                  scope: value === "all" ? "all" : "mine",
                }),
                { scroll: false },
              );
            }}
          >
            <ToggleGroupItem value="mine">My searches</ToggleGroupItem>
            <ToggleGroupItem value="all">All staff</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>

      {filteredSearches.length === 0 ? (
        <Card className="border-line">
          <CardHeader>
            <CardTitle>No searches match this filter</CardTitle>
            <CardDescription>
              Try switching back to all searches to review the rest of your history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
              Show all searches
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[320px_1fr]">
          <div
            role="list"
            aria-label="Recent shelf searches"
            className="flex max-h-[680px] flex-col gap-2.5 overflow-y-auto pr-1"
          >
            {filteredSearches.map((entry) => {
              const summary = summarizeMatches(entry.matches);
              const active = entry.id === selectedSearch?.id;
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
                    <time
                      dateTime={entry.createdAt}
                      className="truncate text-sm font-medium text-brand-ink"
                    >
                      {dateLabel}
                    </time>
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
                <CardTitle>Search from {formatSearchDate(selectedSearch.createdAt)}</CardTitle>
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
                  imageAlt={`Shelf photo searched on ${formatSearchDate(selectedSearch.createdAt)}`}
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
