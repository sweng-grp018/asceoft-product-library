import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/layout/page-heading";
import { PageLoading } from "@/components/layout/page-loading";
import { PhotoTabs } from "@/modules/repository/features/photo-library/photo-tabs";
import { ProductPhotos } from "@/modules/repository/features/photo-library/product-photos";
import { ShelfPhotos } from "@/modules/repository/features/photo-library/shelf-photos";
import { PhotoSearch } from "@/modules/repository/features/shelf-analysis/photo-search";

export const metadata: Metadata = { title: "Photos" };

type Props = { searchParams: Promise<{ tab?: string }> };

export default function Photos(props: Props) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Photos"
        description="Manage shelf and product photos, or search for products in a photo."
      />
      <Suspense fallback={<PageLoading />}>
        <PhotoLibrary {...props} />
      </Suspense>
    </div>
  );
}

async function PhotoLibrary({ searchParams }: Props) {
  const { tab } = await searchParams;
  const active = tab === "products" || tab === "search" ? tab : "shelf";
  return (
    <PhotoTabs active={active}>
      <Suspense key={active} fallback={<PageLoading />}>
        {active === "products" && <ProductPhotos />}
        {active === "shelf" && <ShelfPhotos />}
        {active === "search" && <PhotoSearch />}
      </Suspense>
    </PhotoTabs>
  );
}
