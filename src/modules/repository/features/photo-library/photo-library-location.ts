export type PhotoTab = "shelf" | "products" | "search";

export const photoTabCookie = "lensistry_photo_tab";

export function parsePhotoTab(value: string | undefined): PhotoTab | undefined {
  if (value === "shelf" || value === "products" || value === "search") return value;
}

export function photoLibraryHref(tab: PhotoTab) {
  return `/repository?tab=${tab}`;
}
