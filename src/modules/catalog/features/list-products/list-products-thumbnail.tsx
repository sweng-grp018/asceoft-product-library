"use client";

import Image from "next/image";
import { useState } from "react";
import { categoryIcon } from "./list-products.icons";
import type { CatalogRow } from "./list-products.types";

export function ListProductsThumbnail({
  imageUrl,
  category,
}: Pick<CatalogRow, "imageUrl" | "category">) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const Icon = categoryIcon(category);

  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-tint text-brand">
      {imageUrl && imageUrl !== failedUrl ? (
        <Image
          src={imageUrl}
          alt=""
          fill
          unoptimized
          className="object-contain p-0.5"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} />
      )}
    </span>
  );
}
