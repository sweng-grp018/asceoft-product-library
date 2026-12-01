import Link from "next/link";
import { Images, ScanSearch } from "lucide-react";
import { api } from "@/lib/api";
import { allProducts } from "@/modules/catalog/server/products";
import { currentAccount } from "@/modules/auth/server/viewer";
import { can } from "@/modules/auth/server/permissions";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatShelfPhotoDate } from "@/modules/repository/features/photo-library/shelf-photos";
import { ShelfAnalysisForm } from "@/modules/repository/features/shelf-analysis/shelf-analysis-form";

export function PhotoSearch() {
  return (
    <div className="flex flex-col gap-6">
      <Card className="max-w-4xl border-line">
        <CardHeader>
          <CardTitle>Product photo</CardTitle>
          <CardDescription>
            Choose a photo of a single pack to find similar products.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/search?mode=image">
              <ScanSearch data-icon="inline-start" aria-hidden />
              Search by image
            </Link>
          </Button>
        </CardContent>
      </Card>
      <ShelfAnalysis />
    </div>
  );
}

async function ShelfAnalysis() {
  const account = await currentAccount();
  if (!account || account.role === "PUBLIC") return null;

  const { images, serverInferenceEnabled } = await api<{
    images: { id: string; url: string; createdAt: string }[];
    serverInferenceEnabled: boolean;
  }>("/repository");
  const products = serverInferenceEnabled && images.length ? await allProducts() : [];
  return (
    <Card className="max-w-4xl border-line">
      <CardHeader>
        <CardTitle>Shelf photo</CardTitle>
        <CardDescription>
          {serverInferenceEnabled ? (
            images.length ? (
              <>
                Choose a saved shelf photo from your gallery to find products. Need to scan a new
                shelf? Upload it first in{" "}
                <Link
                  href="/repository?tab=shelf"
                  className="font-medium text-brand underline underline-offset-2"
                >
                  Shelf photos
                </Link>
                .
              </>
            ) : (
              "No saved shelf photos yet. Add one in Shelf photos to find products."
            )
          ) : (
            "Photo search is unavailable right now. You can still save and view shelf photos."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {serverInferenceEnabled && images.length ? (
          <ShelfAnalysisForm
            images={images.map(({ id, url, createdAt }) => ({
              id,
              url,
              createdAt,
              label: formatShelfPhotoDate(createdAt),
            }))}
            products={products.map(({ id, name, sku }) => ({ id, name, sku }))}
            canCorrectMatches={can(account.role, "matches:correct")}
          />
        ) : (
          <Button asChild variant="outline">
            <Link href="/repository?tab=shelf">
              <Images data-icon="inline-start" aria-hidden />
              {images.length ? "View shelf photos" : "Add a shelf photo"}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
