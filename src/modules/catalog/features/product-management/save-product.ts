"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, type Product } from "@/lib/api";
import { auth } from "@/modules/auth/server/session";
import { can } from "@/modules/auth/permissions";
import { actionError } from "@/lib/action-result";

const input = z.object({
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(100),
  category: z.string().trim().max(100),
  description: z.string().trim().max(5000),
});
const createInput = z.object({ ...input.shape, sku: z.string().trim().max(100).optional() });
export async function saveCatalogProduct(
  raw: unknown,
  productId?: string,
): Promise<{ product?: Product; error?: string }> {
  const session = await auth();
  const required = productId ? "products:edit" : "products:create";
  if (!can(session?.user.role, required)) {
    return {
      error: productId
        ? "Only workspace admins can edit products."
        : "Staff access is required to add products.",
    };
  }
  const parsed = (productId ? input : createInput).safeParse(raw);
  if (!parsed.success) return { error: "Enter a product name and check the field lengths." };
  try {
    const path = productId ? `/products/${z.uuid().parse(productId)}` : "/products";
    const result = await api<{ product: Product }>(path, {
      method: productId ? "PATCH" : "POST",
      data: parsed.data,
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
