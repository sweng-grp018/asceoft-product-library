"use client";

import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { ListProductsPagination } from "@/modules/catalog/features/list-products/list-products-pagination";
import { photoLibraryHref } from "./photo-library-location";

export function ProductPhotosPagination(
  props: Omit<ComponentProps<typeof ListProductsPagination>, "onPage">,
) {
  const router = useRouter();
  return (
    <ListProductsPagination
      {...props}
      onPage={(page) => router.push(photoLibraryHref("products", page))}
    />
  );
}
