"use client";

import axios from "axios";
import { validateImageFile } from "@/lib/image";
import { MAX_SEARCH_IMAGE_BYTES } from "./limits";
import {
  prepareImageSearch,
  searchByImage,
  searchUploadedImage,
  type ImageSearchState,
} from "./actions";

export async function submitSearchPhoto(photo: File | null): Promise<ImageSearchState> {
  if (!photo?.size) return { error: "Choose a photo first." };
  const problem = validateImageFile(photo, MAX_SEARCH_IMAGE_BYTES);
  if (problem) return { error: problem };
  try {
    const { upload } = await prepareImageSearch(photo.type, photo.size);
    if (!upload) {
      const data = new FormData();
      data.set("photo", photo);
      return await searchByImage(data);
    }
    await axios.put(upload.url, photo, {
      headers: { "Content-Type": photo.type, "If-None-Match": "*" },
      timeout: 30_000,
    });
    return await searchUploadedImage(upload.uploadId, photo.type);
  } catch {
    return { error: "Could not upload the photo. Please try again." };
  }
}
