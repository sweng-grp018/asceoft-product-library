"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { photoLibraryHref } from "@/modules/repository/features/photo-library/photo-library-location";

export function ProductDetailsBackLink({
  publicView,
  fromImageSearch,
  fromPhotos,
}: {
  publicView: boolean;
  fromImageSearch: boolean;
  fromPhotos: boolean;
}) {
  const router = useRouter();
  const href = fromImageSearch
    ? "/search?mode=image"
    : fromPhotos
      ? photoLibraryHref("products")
      : publicView
        ? "/search"
        : "/products";

  return (
    <Link
      href={href}
      onNavigate={(event) => {
        if (fromImageSearch && window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      className="flex w-fit items-center gap-2 text-sm text-brand hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {fromImageSearch
        ? "Back to search results"
        : fromPhotos
          ? "Back to Photos"
          : "Back to products"}
    </Link>
  );
}
