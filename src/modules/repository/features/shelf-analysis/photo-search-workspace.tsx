"use client";

import Link from "next/link";
import { useState } from "react";
import { Images, ScanSearch, Search } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTab, SectionTabsList } from "@/components/layout/section-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ImageSearchForm } from "@/modules/search/features/image-search/image-search-form";
import {
  photoLibraryHref,
  type PhotoSearchMode,
} from "@/modules/repository/features/photo-library/photo-library-location";
import { ShelfAnalysisForm } from "./shelf-analysis-form";
import type { ShelfPhotoOption } from "./shelf-photo-picker-dialog";

type ProductChoice = { id: string; name: string; sku: string };

export function PhotoSearchWorkspace({
  initialMode,
  initialPhotoId,
  serverInferenceEnabled,
  images,
  products,
  canCorrectMatches,
}: {
  initialMode: PhotoSearchMode;
  initialPhotoId?: string;
  serverInferenceEnabled: boolean;
  images: ShelfPhotoOption[];
  products: ProductChoice[];
  canCorrectMatches: boolean;
}) {
  const [mode, setMode] = useState<PhotoSearchMode>(initialMode);

  function changeMode(value: string) {
    if (value !== "shelf" && value !== "lookup") return;
    setMode(value);
    window.history.replaceState(null, "", photoLibraryHref("search", { mode: value }));
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-muted">
        Scan a saved store shelf photo (with match history and admin corrections) or run a quick
        photo lookup against your product catalog without leaving the workspace.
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
                description="Upload any photo or take one with your camera for an instant catalog lookup. Not saved to your shelf gallery."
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
      </Tabs>
    </div>
  );
}
