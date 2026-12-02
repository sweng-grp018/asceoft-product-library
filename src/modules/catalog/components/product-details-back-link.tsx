"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export function ProductDetailsBackLink({
  publicView,
  fromImageSearch,
  fromPhotoSearch,
  photoLibraryHref,
}: {
  publicView: boolean;
  fromImageSearch: boolean;
  fromPhotoSearch?: boolean;
  photoLibraryHref?: string;
}) {
  const router = useRouter();
  const useHistoryBack = fromImageSearch || Boolean(fromPhotoSearch);
  const href = fromImageSearch
    ? "/search?mode=image"
    : fromPhotoSearch
      ? "/repository?tab=search&mode=lookup"
      : photoLibraryHref
        ? photoLibraryHref
        : publicView
          ? "/search"
          : "/products";

  const label = fromImageSearch
    ? "Back to search results"
    : fromPhotoSearch
      ? "Back to Photo search"
      : photoLibraryHref
        ? "Back to Product photos"
        : "Back to products";

  return (
    <Link
      href={href}
      onNavigate={(event) => {
        if (useHistoryBack && window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      className="flex w-fit items-center gap-2 text-sm text-brand hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}
