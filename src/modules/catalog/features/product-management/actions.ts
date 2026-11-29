"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, type Product } from "@/lib/api";
import { auth } from "@/modules/auth/server/session";
import { can, type Permission } from "@/modules/auth/permissions";
import { actionError, type ActionResult } from "@/lib/action-result";

async function requireCatalogPermission(permission: Permission) {
  const session = await auth();
  if (!session || !can(session.user.role, permission)) {
    throw new Error("Admin access required");
  }
  return session;
}

export async function loadProductPhotos(productId: string): Promise<{
  photos?: { id: string; url: string | null }[];
  canPrepare?: boolean;
  indexStatus?: Product["indexStatus"];
  error?: string;
}> {
  try {
    const session = await requireCatalogPermission("catalog:internal");
    const id = z.uuid().safeParse(productId);
    if (!id.success) return { error: "This product could not be found." };
    const { product, photos, serverInferenceEnabled } = await api<{
      product: Product;
      photos: { id: string; url: string | null }[];
      serverInferenceEnabled: boolean;
    }>(`/products/${id.data}`);
    return {
      photos,
      indexStatus: product.indexStatus,
      canPrepare: serverInferenceEnabled && can(session.user.role, "indexing:run"),
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function indexProduct(productId: string): Promise<ActionResult> {
  try {
    await requireCatalogPermission("indexing:run");
    await api(`/products/${z.uuid().parse(productId)}/index`, { method: "POST", timeout: 120000 });
    revalidatePath(`/products/${productId}`);
    revalidatePath("/repository");
    revalidatePath("/dashboard");
    return { message: "Product photos are ready for search." };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteReferencePhoto(
  productId: string,
  imageId: string,
): Promise<ActionResult> {
  try {
    await requireCatalogPermission("reference-images:manage");
    await api(`/products/${z.uuid().parse(productId)}/images/${z.uuid().parse(imageId)}`, {
      method: "DELETE",
    });
    revalidatePath(`/products/${productId}`);
    revalidatePath("/products");
    revalidatePath("/repository");
    revalidatePath("/dashboard");
    return {};
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteReferencePhotos(
  productId: string,
  imageIds: string[],
): Promise<{ deletedIds: string[]; error?: string }> {
  const deletedIds: string[] = [];
  try {
    await requireCatalogPermission("reference-images:manage");
    const input = z
      .object({ productId: z.uuid(), imageIds: z.array(z.uuid()).min(1).max(100) })
      .safeParse({ productId, imageIds });
    if (!input.success) return { deletedIds, error: "Select up to 100 photos from this product." };
    for (const imageId of new Set(input.data.imageIds)) {
      try {
        await api(`/products/${input.data.productId}/images/${imageId}`, { method: "DELETE" });
        deletedIds.push(imageId);
      } catch {
        // Keep going so successful deletions are reflected even if another photo fails.
      }
    }
    if (deletedIds.length) {
      for (const path of [`/products/${productId}`, "/products", "/repository", "/dashboard"])
        revalidatePath(path);
    }
    return {
      deletedIds,
      ...(deletedIds.length < new Set(imageIds).size
        ? { error: "Some photos could not be deleted. Try again for the remaining selection." }
        : {}),
    };
  } catch (error) {
    return { deletedIds, ...actionError(error) };
  }
}
