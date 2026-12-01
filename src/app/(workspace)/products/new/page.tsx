import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requirePermission } from "@/modules/auth/server/permissions";
import { previewCatalogProductCode } from "@/modules/catalog/features/product-management/save-product";
import { ProductForm } from "@/modules/catalog/components/product-form";

async function CreateProductForm() {
  await requirePermission("products:create");
  const { preview, error } = await previewCatalogProductCode();
  return <ProductForm title="Add a product" codePreview={preview} codeError={error} />;
}

export default function NewProduct() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CreateProductForm />
    </Suspense>
  );
}
