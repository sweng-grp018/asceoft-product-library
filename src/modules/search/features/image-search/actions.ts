"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { actionError, type ActionResult } from "@/lib/action-result";
import { validateImageFile } from "@/lib/image";
import { MAX_SEARCH_IMAGE_BYTES } from "./limits";

export type ImageSearchProduct = {
  productId: string;
  name: string;
  sku: string;
  brand: string | null;
  imageUrl: string | null;
};

export type ImageSearchDetection = {
  source: "detection" | "whole-image";
  boundingBox: [number, number, number, number];
  similarity: number | null;
  product: ImageSearchProduct | null;
};

export type ImageSearchState = ActionResult & {
  width?: number;
  height?: number;
  detections?: ImageSearchDetection[];
};

type SearchResponse = {
  width: number;
  height: number;
  detections: ImageSearchDetection[];
};

export async function prepareImageSearch(contentType: string, size: number) {
  return api<{ upload: { uploadId: string; url: string } | null }>(
    "/products/image-search/upload",
    {
      method: "POST",
      data: { contentType, size },
    },
  );
}

async function runImageSearch(
  data: { contentType: string } & ({ imageBase64: string } | { uploadId: string }),
): Promise<ImageSearchState> {
  try {
    const result = await api<SearchResponse>("/products/image-search", {
      method: "POST",
      data,
      timeout: 125000,
    });
    revalidatePath("/repository");
    return result;
  } catch (error) {
    if (error instanceof Error && "status" in error && Number(error.status) >= 500)
      return { error: "Photo search is unavailable right now. Please try again later." };
    return actionError(error);
  }
}

export async function searchUploadedImage(uploadId: string, contentType: string) {
  return runImageSearch({ uploadId, contentType });
}

export async function searchByImage(data: FormData): Promise<ImageSearchState> {
  const photo = data.get("photo");
  if (!(photo instanceof File) || !photo.size) return { error: "Choose a photo first." };
  const problem = validateImageFile(photo, MAX_SEARCH_IMAGE_BYTES);
  if (problem) return { error: problem };

  return runImageSearch({
    contentType: photo.type,
    imageBase64: Buffer.from(await photo.arrayBuffer()).toString("base64"),
  });
}
