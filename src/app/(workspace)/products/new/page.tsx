import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageLoading } from "@/components/layout/page-loading";
import { requirePermission } from "@/modules/auth/server/permissions";
import { previewCatalogProductCode } from "@/modules/catalog/features/product-management/save-product";
import { ProductForm } from "@/modules/catalog/components/product-form";

async function RedirectToCreate() {
  await requirePermission("products:create");
  const { preview, error } = await previewCatalogProductCode();
  return <ProductForm title="Add a product" codePreview={preview} codeError={error} />;
  return redirect("/products?new=1");
}

export default function NewProduct() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RedirectToCreate />
    </Suspense>
  );
}
