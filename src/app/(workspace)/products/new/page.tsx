import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requirePermission } from "@/modules/auth/server/permissions";
import { ProductForm } from "@/modules/catalog/components/product-form";

async function CreateProductForm() {
  await requirePermission("products:create");
  return <ProductForm title="Add a product" />;
}

export default function NewProduct() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CreateProductForm />
    </Suspense>
  );
}
