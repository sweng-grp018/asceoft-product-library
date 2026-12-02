import { Suspense } from "react";
import { notFound } from "next/navigation";
import { api, type Product } from "@/lib/api";
import { currentAccount } from "@/modules/auth/server/viewer";
import { can } from "@/modules/auth/server/permissions";
import { ProductDetailsView } from "@/modules/catalog/components/product-details";
import { PageLoading } from "@/components/layout/page-loading";
import {
  parsePhotoPage,
  parseProductPhotoQuery,
  parseProductPhotoStatus,
  photoLibraryHref,
} from "@/modules/repository/features/photo-library/photo-library-location";

type Props = {
  params: Promise<{ productId: string }>;
  searchParams: Promise<{
    from?: string;
    page?: string | string[];
    q?: string | string[];
    status?: string | string[];
  }>;
};

async function Details({ params, searchParams }: Props) {
  const [{ productId }, { from, page, q, status }] = await Promise.all([params, searchParams]);
  try {
    const [result, account, photoResult] = await Promise.all([
      api<{
        product: Product;
        catalogImageUrl: string | null;
        serverInferenceEnabled: boolean;
      }>(`/products/${encodeURIComponent(productId)}`, {}, false),
      currentAccount(),
      api<{ images: { id: string; url: string }[] }>(
        `/products/${encodeURIComponent(productId)}/images`,
      ),
    ]);
    return (
      <ProductDetailsView
        product={result.product}
        photos={photoResult.images}
        catalogImageUrl={result.catalogImageUrl}
        fromPhotoSearch={from === "photo-search"}
        photoLibraryHref={
          from === "photos"
            ? photoLibraryHref("products", {
                page: parsePhotoPage(page),
                q: parseProductPhotoQuery(q),
                status: parseProductPhotoStatus(status),
              })
            : undefined
        }
        canEdit={can(account?.role, "products:edit")}
        canManageReferenceImages={can(account?.role, "reference-images:manage")}
        canPrepare={result.serverInferenceEnabled && can(account?.role, "indexing:run")}
      />
    );
  } catch (error) {
    if (error instanceof Error && "status" in error && [400, 404].includes(Number(error.status)))
      notFound();
    throw error;
  }
}
export default function ProductDetails(props: Props) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Details {...props} />
    </Suspense>
  );
}
