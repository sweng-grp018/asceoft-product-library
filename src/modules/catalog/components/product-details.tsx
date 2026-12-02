import { cn } from "cn";
import type { Product } from "@/lib/api";
import { PageHeading } from "@/components/layout/page-heading";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { deleteReferencePhotos } from "../features/product-management/actions";
import { ProductPhotoActions } from "./product-photo-actions";
import { ProductPhotoGallery } from "./product-photo-gallery";
import { ProductDetailsBackLink } from "./product-details-back-link";
import { ProductInformationCard } from "./product-information-card";

export function ProductDetailsView({
  product,
  photos = [],
  catalogImageUrl,
  canEdit = false,
  canManageReferenceImages = false,
  canPrepare = false,
  publicView = false,
  fromImageSearch = false,
  fromPhotoSearch = false,
  photoLibraryHref,
}: {
  product: Product;
  photos?: { id: string; url: string | null }[];
  catalogImageUrl?: string | null;
  canEdit?: boolean;
  canManageReferenceImages?: boolean;
  canPrepare?: boolean;
  publicView?: boolean;
  fromImageSearch?: boolean;
  fromPhotoSearch?: boolean;
  photoLibraryHref?: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <ProductDetailsBackLink
        publicView={publicView}
        fromImageSearch={fromImageSearch}
        fromPhotoSearch={fromPhotoSearch}
        photoLibraryHref={photoLibraryHref}
      />
      {publicView && (
        <PageHeading
          title={product.name}
          description={`${product.brand || "No brand"} · ${product.sku}`}
        />
      )}
      <div className={cn("grid items-start gap-6", publicView && "lg:grid-cols-2")}>
        {publicView ? (
          <Card className="border-line">
            <CardHeader>
              <CardTitle>Product details</CardTitle>
              <CardDescription>{product.category || "Uncategorized"}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <p className="text-sm leading-relaxed text-ink-muted">
                {product.description || "No description added yet."}
              </p>
              <dl className="grid grid-cols-2 gap-5 text-sm">
                <div>
                  <dt className="text-xs text-ink-muted">Product code</dt>
                  <dd className="mt-1 font-mono break-all text-brand-ink">{product.sku}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Brand</dt>
                  <dd className="mt-1">{product.brand || "No brand"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        ) : (
          <ProductInformationCard product={product} canEdit={canEdit} />
        )}
        {!publicView && catalogImageUrl ? (
          <Card role="region" aria-label="Catalog photo" className="border-line">
            <CardHeader>
              <CardTitle>Catalog photo</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-w-sm">
                <ProductPhotoGallery
                  photos={[{ id: product.id, url: catalogImageUrl }]}
                  productName={product.name}
                />
              </div>
            </CardContent>
          </Card>
        ) : null}
        <Card role="region" aria-label="Product photos" className="border-line">
          <CardHeader>
            <CardTitle>Product photos</CardTitle>
            <CardDescription>
              {publicView
                ? "Select a photo to open the gallery."
                : "Clear photos help your team recognize similar packs."}
            </CardDescription>
          </CardHeader>
          <CardContent
            className={cn(
              "grid items-start gap-5",
              !publicView && "gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]",
            )}
          >
            <div className={cn(!publicView && "w-full max-w-sm")}>
              <ProductPhotoGallery
                photos={photos}
                productName={product.name}
                emptyLabel={publicView ? "No photos available" : "No photos saved yet"}
                onDelete={
                  canManageReferenceImages
                    ? deleteReferencePhotos.bind(null, product.id)
                    : undefined
                }
              />
            </div>
            {canManageReferenceImages && (
              <div className="flex min-w-0 max-w-lg flex-col gap-4">
                <ProductPhotoActions
                  productId={product.id}
                  canPrepare={canPrepare}
                  hasPhotos={product.images.length > 0}
                  processing={product.indexStatus === "PROCESSING"}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
