export type PhotoTab = "shelf" | "products" | "search";

export const photoTabCookie = "lensistry_photo_tab";

export function parsePhotoTab(value: string | undefined): PhotoTab | undefined {
  if (value === "shelf" || value === "products" || value === "search") return value;
}

export function parsePhotoPage(value: string | string[] | undefined) {
  const page = typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export function photoLibraryHref(tab: PhotoTab, page = 1) {
  return `/repository?tab=${tab}${tab === "products" && page > 1 ? `&page=${page}` : ""}`;
}
