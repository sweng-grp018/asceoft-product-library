import { api, type SearchHistoryEntry } from "@/lib/api";
import { allProducts } from "@/modules/catalog/server/products";
import { currentAccount } from "@/modules/auth/server/viewer";
import { can } from "@/modules/auth/server/permissions";
import { formatShelfPhotoDate } from "@/modules/repository/features/photo-library/shelf-photos";
import type {
  PhotoSearchMode,
  SearchHistoryKindFilter,
  SearchHistoryScope,
} from "@/modules/repository/features/photo-library/photo-library-location";
import { PhotoSearchWorkspace } from "./photo-search-workspace";

export async function PhotoSearch({
  initialMode = "shelf",
  initialPhotoId,
  initialScope = "mine",
  initialKind = "all",
}: {
  initialMode?: PhotoSearchMode;
  initialPhotoId?: string;
  initialScope?: SearchHistoryScope;
  initialKind?: SearchHistoryKindFilter;
}) {
  const account = await currentAccount();
  if (!account || account.role === "PUBLIC") return null;

  const isAdmin = account.role === "ADMIN";
  const scope: SearchHistoryScope = isAdmin && initialScope === "all" ? "all" : "mine";

  const [{ images, serverInferenceEnabled }, { searches }, products] = await Promise.all([
    api<{
      images: { id: string; url: string; createdAt: string }[];
      serverInferenceEnabled: boolean;
    }>("/repository"),
    api<{ searches: SearchHistoryEntry[] }>(
      `/repository/searches/recent?scope=${scope}&kind=${initialKind}`,
    ),
    allProducts(),
  ]);

  return (
    <PhotoSearchWorkspace
      initialMode={initialMode}
      initialPhotoId={initialPhotoId}
      initialScope={scope}
      initialKind={initialKind}
      initialSearches={searches}
      serverInferenceEnabled={serverInferenceEnabled}
      images={images.map(({ id, url, createdAt }) => ({
        id,
        url,
        createdAt,
        label: formatShelfPhotoDate(createdAt),
      }))}
      products={products.map(({ id, name, sku }) => ({ id, name, sku }))}
      isAdmin={isAdmin}
      canCorrectMatches={can(account.role, "matches:correct")}
    />
  );
}
