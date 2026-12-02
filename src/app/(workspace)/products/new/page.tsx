import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageLoading } from "@/components/layout/page-loading";
import { requirePermission } from "@/modules/auth/server/permissions";

async function RedirectToCreate() {
  await requirePermission("products:create");
  return redirect("/products?new=1");
}

export default function NewProduct() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RedirectToCreate />
    </Suspense>
  );
}
