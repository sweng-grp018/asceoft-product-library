"use client";

import { PhotoUploadForm } from "@/modules/repository/features/photo-upload/photo-upload-form";
import { ActionForm } from "@/components/action-form";
import { indexProduct } from "../features/product-management/actions";

export function ProductPhotoActions({
  productId,
  canPrepare,
  hasPhotos,
  processing,
  onChange,
}: {
  productId: string;
  canPrepare: boolean;
  hasPhotos: boolean;
  processing: boolean;
  onChange?: () => void;
}) {
  return (
    <>
      <PhotoUploadForm productId={productId} onSaved={onChange} />
      {canPrepare && hasPhotos && !processing ? (
        <ActionForm
          action={indexProduct.bind(null, productId)}
          submitLabel="Prepare photos for search"
          variant="outline"
          onSuccess={onChange}
        />
      ) : (
        <p className="text-xs leading-relaxed text-ink-muted">
          {canPrepare
            ? processing
              ? "The photos are being prepared for search."
              : "Add a photo before preparing this product for photo search."
            : "Photo search is not available yet. You can still save photos and find products by name."}
        </p>
      )}
    </>
  );
}
