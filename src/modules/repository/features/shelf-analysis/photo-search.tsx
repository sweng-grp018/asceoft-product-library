import { api } from "@/lib/api";
import { allProducts } from "@/modules/catalog/server/products";
import { currentAccount } from "@/modules/auth/server/viewer";
import { can } from "@/modules/auth/server/permissions";
import { formatShelfPhotoDate } from "@/modules/repository/features/photo-library/shelf-photos";
import type { PhotoSearchMode } from "@/modules/repository/features/photo-library/photo-library-location";
import { PhotoSearchWorkspace } from "./photo-search-workspace";

export async function PhotoSearch({
  initialMode = "shelf",
  initialPhotoId,
}: {
  initialMode?: PhotoSearchMode;
  initialPhotoId?: string;
}) {
  const account = await currentAccount();
  if (!account || account.role === "PUBLIC") return null;

  const { images, serverInferenceEnabled } = await api<{
    images: { id: string; url: string; createdAt: string }[];
    serverInferenceEnabled: boolean;
  }>("/repository");

  const products = serverInferenceEnabled ? await allProducts() : [];

  return (
    <PhotoSearchWorkspace
      initialMode={initialMode}
      initialPhotoId={initialPhotoId}
      serverInferenceEnabled={serverInferenceEnabled}
      images={images.map(({ id, url, createdAt }) => ({
        id,
        url,
        createdAt,
        label: formatShelfPhotoDate(createdAt),
      }))}
      products={products.map(({ id, name, sku }) => ({ id, name, sku }))}
      canCorrectMatches={can(account.role, "matches:correct")}
    />
  );
}
