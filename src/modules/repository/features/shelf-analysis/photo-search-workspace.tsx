"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { History, Images, ScanSearch, Search } from "lucide-react";
import type { SearchHistoryEntry } from "@/lib/api";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTab, SectionTabsList } from "@/components/layout/section-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ImageSearchForm } from "@/modules/search/features/image-search/image-search-form";
import {
  photoLibraryHref,
  type PhotoSearchMode,
  type SearchHistoryKindFilter,
  type SearchHistoryScope,
} from "@/modules/repository/features/photo-library/photo-library-location";
import { SearchHistoryBrowser } from "./search-history-browser";
import { ShelfAnalysisForm } from "./shelf-analysis-form";
import type { ShelfPhotoOption } from "./shelf-photo-picker-dialog";

type ProductChoice = { id: string; name: string; sku: string };

export function PhotoSearchWorkspace({
  initialMode,
  initialPhotoId,
  initialScope,
  initialKind,
  initialSearches,
  serverInferenceEnabled,
  images,
  products,
  isAdmin,
  canCorrectMatches,
}: {
  initialMode: PhotoSearchMode;
  initialPhotoId?: string;
  initialScope: SearchHistoryScope;
  initialKind: SearchHistoryKindFilter;
  initialSearches: SearchHistoryEntry[];
  serverInferenceEnabled: boolean;
  images: ShelfPhotoOption[];
  products: ProductChoice[];
  isAdmin: boolean;
  canCorrectMatches: boolean;
}) {
  const [mode, setMode] = useState<PhotoSearchMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function changeMode(value: string) {
    if (value !== "shelf" && value !== "lookup" && value !== "history") return;
    setMode(value);
    window.history.replaceState(
      null,
      "",
      photoLibraryHref("search", {
        mode: value,
        scope: value === "history" ? initialScope : undefined,
        kind: value === "history" ? initialKind : undefined,
      }),
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-muted">
        Scan a saved store shelf photo or run a quick photo lookup against your product catalog.
        Both are recorded in Recent searches for review and admin match corrections.
      </p>

      <Tabs value={mode} activationMode="manual" onValueChange={changeMode} className="gap-5">
        <SectionTabsList aria-label="Photo search mode">
          <SectionTab value="shelf">
            <Images aria-hidden />
            Saved shelf scan
          </SectionTab>
          <SectionTab value="lookup">
            <Search aria-hidden />
            Quick photo lookup
          </SectionTab>
          <SectionTab value="history">
            <History aria-hidden />
            Recent searches
          </SectionTab>
        </SectionTabsList>

        <TabsContent value="shelf" forceMount className="data-[state=inactive]:hidden">
          <Card className="max-w-4xl border-line">
            <CardHeader>
              <CardTitle>Saved shelf scan</CardTitle>
              <CardDescription>
                {serverInferenceEnabled
                  ? "Pick or upload a store shelf photo to detect products, save search history, and let workspace admins correct matches."
                  : "Photo search is unavailable right now. You can still save and view shelf photos."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {serverInferenceEnabled ? (
                <ShelfAnalysisForm
                  images={images}
                  products={products}
                  canCorrectMatches={canCorrectMatches}
                  initialImageId={initialPhotoId}
                />
              ) : (
                <Button asChild variant="outline">
                  <Link href={photoLibraryHref("shelf")}>
                    <Images data-icon="inline-start" aria-hidden />
                    {images.length ? "View shelf photos" : "Add a shelf photo"}
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="lookup" forceMount className="data-[state=inactive]:hidden">
          <div className="max-w-4xl">
            {serverInferenceEnabled ? (
              <ImageSearchForm
                enabled={true}
                signedIn={true}
                inputId="workspace-query-photo"
                title="Quick photo lookup"
                description="Upload any photo or take one with your camera for an instant catalog lookup. Saved in Recent searches, separate from your shelf gallery."
                photoLabel="Photo to look up"
                productHref={(productId) => `/products/${productId}?from=photo-search`}
              />
            ) : (
              <Card className="border-line">
                <CardHeader>
                  <CardTitle>Quick photo lookup</CardTitle>
                  <CardDescription>
                    Photo search is unavailable right now. You can still search products by name or
                    product code.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="outline">
                    <Link href="/products">
                      <ScanSearch data-icon="inline-start" aria-hidden />
                      Go to Products
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
        <TabsContent value="history">
          <SearchHistoryBrowser
            initialSearches={initialSearches}
            products={products}
            isAdmin={isAdmin}
            canCorrectMatches={canCorrectMatches}
            scope={initialScope}
            kind={initialKind}
            serverInferenceEnabled={serverInferenceEnabled}
            onScanShelf={() => changeMode("shelf")}
            onQuickLookup={() => changeMode("lookup")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
