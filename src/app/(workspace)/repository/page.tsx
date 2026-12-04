import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHeading } from "@/components/layout/page-heading";
import { PageLoading } from "@/components/layout/page-loading";
import { PhotoTabs } from "@/modules/repository/features/photo-library/photo-tabs";
import { ProductPhotos } from "@/modules/repository/features/photo-library/product-photos";
import { ShelfPhotos } from "@/modules/repository/features/photo-library/shelf-photos";
import { PhotoSearch } from "@/modules/repository/features/shelf-analysis/photo-search";
import { currentAccount } from "@/modules/auth/server/viewer";
import {
  parsePhotoId,
  parsePhotoPage,
  parsePhotoSearchMode,
  parsePhotoTab,
  parseProductPhotoQuery,
  parseProductPhotoStatus,
  parseSearchHistoryKind,
  parseSearchHistoryScope,
  photoTabCookie,
} from "@/modules/repository/features/photo-library/photo-library-location";

export const metadata: Metadata = { title: "Photos" };

type Props = {
  searchParams: Promise<{
    tab?: string;
    page?: string | string[];
    q?: string | string[];
    status?: string | string[];
    mode?: string | string[];
    photo?: string | string[];
    scope?: string | string[];
    kind?: string | string[];
  }>;
};

export default function Photos(props: Props) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Photos"
        description="Save store shelf photos to scan, manage reference product photos, or search the catalog by photo."
      />
      <Suspense fallback={<PageLoading />}>
        <PhotoLibrary {...props} />
      </Suspense>
    </div>
  );
}

async function PhotoLibrary({ searchParams }: Props) {
  const { tab, page, q, status, mode, photo, scope, kind } = await searchParams;
  const account = await currentAccount();
  const requested = parsePhotoTab(tab);
  const active =
    requested ?? parsePhotoTab((await cookies()).get(photoTabCookie)?.value) ?? "shelf";
  const photoId = parsePhotoId(photo);
  const searchMode = parsePhotoSearchMode(mode, Boolean(photoId));
  const historyScope = parseSearchHistoryScope(scope, account?.role === "ADMIN");
  const historyKind = parseSearchHistoryKind(kind);

  return (
    <PhotoTabs active={active} explicit={Boolean(requested)}>
      <Suspense key={active} fallback={<PageLoading />}>
        {active === "products" && (
          <ProductPhotos
            page={parsePhotoPage(page)}
            query={parseProductPhotoQuery(q)}
            status={parseProductPhotoStatus(status)}
          />
        )}
        {active === "shelf" && <ShelfPhotos />}
        {active === "search" && (
          <PhotoSearch
            initialMode={searchMode}
            initialPhotoId={photoId}
            initialScope={historyScope}
            initialKind={historyKind}
          />
        )}
      </Suspense>
    </PhotoTabs>
  );
}
