"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, type Product } from "@/lib/api";
import { auth } from "@/modules/auth/server/session";
import { can } from "@/modules/auth/permissions";
import { actionError } from "@/lib/action-result";

export type ProductCodePreview = { code: string; token: string };

export async function previewCatalogProductCode(): Promise<{
  preview?: ProductCodePreview;
  error?: string;
}> {
  try {
    return { preview: await api<ProductCodePreview>("/products/code-preview", { method: "POST" }) };
  } catch (error) {
    return actionError(error);
  }
}

const input = z.object({
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(100),
  category: z.string().trim().max(100),
  description: z.string().trim().max(5000),
});
export async function saveCatalogProduct(
  raw: unknown,
  productId?: string,
  codeToken?: string,
): Promise<{ product?: Product; error?: string; codeUnavailable?: boolean }> {
  const session = await auth();
  const required = productId ? "products:edit" : "products:create";
  if (!can(session?.user.role, required)) {
    return {
      error: productId
        ? "Only workspace admins can edit products."
        : "Staff access is required to add products.",
    };
  }
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { error: "Enter a product name and check the field lengths." };
  try {
    const path = productId ? `/products/${z.uuid().parse(productId)}` : "/products";
    const result = await api<{ product: Product }>(path, {
      method: productId ? "PATCH" : "POST",
      data: productId ? parsed.data : { ...parsed.data, codeToken },
    });
    for (const route of [
      "/products",
      "/dashboard",
      "/search",
      "/repository",
      ...(productId ? [`/products/${productId}`] : []),
    ])
      revalidatePath(route);
    return result;
  } catch (error) {
    if (!productId && error instanceof Error && "status" in error && error.status === 409) {
      return { codeUnavailable: true };
    }
    return actionError(error);
  }
}
export async function removeCatalogProduct(productId: string): Promise<{ error?: string }> {
  const session = await auth();
  if (!can(session?.user.role, "products:delete")) {
    return { error: "Only workspace admins can delete products." };
  }
  try {
    await api(`/products/${z.uuid().parse(productId)}`, { method: "DELETE" });
    for (const route of ["/products", "/dashboard", "/search", "/repository"])
      revalidatePath(route);
    return {};
  } catch (error) {
    return actionError(error);
  }
}
