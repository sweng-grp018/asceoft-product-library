"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductPhotoGallery } from "../../components/product-photo-gallery";
import { ProductPhotoActions } from "../../components/product-photo-actions";
import { deleteReferencePhotos, loadProductPhotos } from "../product-management/actions";

export function ListProductsEditPhotos({
  productId,
  productName,
  canManageReferenceImages,
}: {
  productId: string;
  productName: string;
  canManageReferenceImages: boolean;
}) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadProductPhotos>> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const photos = await loadProductPhotos(productId);
        if (active) setResult(photos);
      } catch {
        if (active) setResult({ error: "We could not load the product photos." });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [productId, attempt]);

  async function deletePhotos(ids: string[]) {
    const deleted = await deleteReferencePhotos(productId, ids);
    setResult((current) => {
      if (!current?.photos) return current;
      const photos = current.photos.filter((photo) => !deleted.deletedIds.includes(photo.id));
      return { ...current, photos, indexStatus: photos.length ? current.indexStatus : "PENDING" };
    });
    return deleted;
  }

  if (!result) {
    return (
      <p role="status" className="py-8 text-center text-sm text-ink-muted">
        Loading product photos…
      </p>
    );
  }
  if (result.error) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <p role="alert" className="text-sm text-ink-muted">
          {result.error}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            setResult(null);
            setAttempt((current) => current + 1);
          }}
        >
          Retry loading photos
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <ProductPhotoGallery
        photos={result.photos ?? []}
        productName={productName}
        onDelete={canManageReferenceImages ? deletePhotos : undefined}
      />
      {canManageReferenceImages && (
        <ProductPhotoActions
          productId={productId}
          canPrepare={Boolean(result.canPrepare)}
          hasPhotos={Boolean(result.photos?.length)}
          processing={result.indexStatus === "PROCESSING"}
          onChange={() => setAttempt((current) => current + 1)}
        />
      )}
    </div>
  );
}
