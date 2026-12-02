"use client";

import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { ListProductsPagination } from "@/modules/catalog/features/list-products/list-products-pagination";
import { photoLibraryHref, type ProductPhotoStatus } from "./photo-library-location";

export function ProductPhotosPagination({
  query,
  status,
  ...props
}: Omit<ComponentProps<typeof ListProductsPagination>, "onPage"> & {
  query?: string;
  status?: ProductPhotoStatus;
}) {
  const router = useRouter();
  return (
    <ListProductsPagination
      {...props}
      onPage={(page) => router.push(photoLibraryHref("products", { page, q: query, status }))}
    />
  );
}
