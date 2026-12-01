import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Package } from "lucide-react";
import { api, type Product } from "@/lib/api";
import { ProductPhotoImage } from "@/modules/catalog/components/product-photo-gallery";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/modules/catalog/features/list-products/status-pill";
import { photoLibraryHref } from "./photo-library-location";
import { ProductPhotosPagination } from "./product-photos-pagination";

type Preview = { id: string; url: string | null };
type ProductPhotoPage = {
  products: (Pick<Product, "id" | "sku" | "name" | "brand" | "category" | "indexStatus"> & {
    photoCount: number;
    photos: Preview[];
    catalogPhoto: Preview | null;
  })[];
  total: number;
  ready: number;
  page: number;
  pageSize: number;
};

export async function ProductPhotos({ page }: { page: number }) {
  const result = await api<ProductPhotoPage>(`/products/photos?page=${page}`);
  if (result.page !== page) redirect(photoLibraryHref("products", result.page));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-muted">
        {result.ready} of {result.total} products are ready for photo search.
      </p>
      {result.products.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.products.map((product) => {
            const { catalogPhoto, photos, photoCount } = product;
            const [cover, ...otherPhotos] = photos.length
              ? photos
              : catalogPhoto
                ? [catalogPhoto]
                : [];
            const detailHref = `/products/${product.id}?from=photos${page > 1 ? `&page=${page}` : ""}`;

            return (
              <Card key={product.id} className="border-line">
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs break-all text-ink-muted">
                      {product.sku}
                    </span>
                    <StatusPill status={product.indexStatus} />
                  </div>
                  <CardTitle>{product.name}</CardTitle>
                  <CardDescription>
                    {[product.brand, product.category].filter(Boolean).join(" · ")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex aspect-[3/2] gap-2">
                    <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-line bg-muted">
                      {cover ? (
                        <ProductPhotoImage
                          photo={cover}
                          name={
                            photos.length
                              ? `${product.name} photo 1`
                              : `${product.name} catalog photo`
                          }
                        />
                      ) : (
                        <span className="flex flex-col items-center gap-2 text-sm text-ink-muted">
                          <Package aria-hidden className="size-8" />
                          No photos yet
                        </span>
                      )}
                    </div>
                    {otherPhotos.length > 0 && (
                      <div className="grid w-1/3 shrink-0 auto-rows-fr gap-2">
                        {otherPhotos.map((photo, index) => (
                          <div
                            key={photo.id}
                            className="relative min-h-0 overflow-hidden rounded-lg border border-line bg-muted"
                          >
                            <ProductPhotoImage
                              photo={photo}
                              name={`${product.name} photo ${index + 2}`}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-ink-muted">
                    {!photos.length && catalogPhoto && "Catalog photo · "}
                    {photoCount} {photoCount === 1 ? "saved photo" : "saved photos"}
                  </p>
                </CardContent>
                <CardFooter className="mt-auto">
                  <Button asChild variant="brand-ghost">
                    <Link href={detailHref}>
                      View product and photos
                      <ArrowRight data-icon="inline-end" aria-hidden />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-ink-muted">
          Add a product first, then save a clear photo of its pack.
        </p>
      )}
      {result.total > 0 && (
        <ProductPhotosPagination
          shownCount={result.products.length}
          total={result.total}
          page={page}
          pageCount={Math.ceil(result.total / result.pageSize)}
          pageSize={result.pageSize}
        />
      )}
    </div>
  );
}
