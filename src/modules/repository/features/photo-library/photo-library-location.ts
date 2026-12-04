export type PhotoTab = "shelf" | "products" | "search";
export type ProductPhotoStatus = "all" | "ready" | "not-ready";
export type PhotoSearchMode = "shelf" | "lookup" | "history";
export type SearchHistoryScope = "mine" | "all";
export type SearchHistoryKindFilter = "all" | "shelf" | "product";

export const photoTabCookie = "lensistry_photo_tab";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function singleParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export function parsePhotoTab(value: string | string[] | undefined): PhotoTab | undefined {
  const param = singleParam(value);
  if (param === "shelf" || param === "products" || param === "search") return param;
}

export function parsePhotoPage(value: string | string[] | undefined) {
  const param = singleParam(value);
  const page = param ? Number(param) : NaN;
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export function parseProductPhotoQuery(value: string | string[] | undefined) {
  return (singleParam(value) ?? "").trim().slice(0, 150);
}

export function parseProductPhotoStatus(value: string | string[] | undefined): ProductPhotoStatus {
  const param = singleParam(value);
  if (param === "ready" || param === "not-ready") return param;
  return "all";
}

export function parsePhotoSearchMode(
  value: string | string[] | undefined,
  hasPhotoId = false,
): PhotoSearchMode {
  if (hasPhotoId) return "shelf";
  const param = singleParam(value);
  if (param === "lookup" || param === "history") return param;
  return "shelf";
}

export function parseSearchHistoryScope(
  value: string | string[] | undefined,
  isAdmin: boolean,
): SearchHistoryScope {
  return isAdmin && singleParam(value) === "all" ? "all" : "mine";
}

export function parseSearchHistoryKind(
  value: string | string[] | undefined,
): SearchHistoryKindFilter {
  const param = singleParam(value);
  if (param === "shelf" || param === "product") return param;
  return "all";
}

export function parsePhotoId(value: string | string[] | undefined): string | undefined {
  const param = singleParam(value);
  if (param && uuidPattern.test(param)) return param;
}

export type PhotoLibraryHrefOptions = {
  page?: number;
  q?: string;
  status?: ProductPhotoStatus;
  mode?: PhotoSearchMode;
  photo?: string;
  scope?: SearchHistoryScope;
  kind?: SearchHistoryKindFilter;
};

export function photoLibraryHref(tab: PhotoTab, options: number | PhotoLibraryHrefOptions = {}) {
  const opts: PhotoLibraryHrefOptions = typeof options === "number" ? { page: options } : options;
  const params = new URLSearchParams({ tab });

  if (tab === "products") {
    const q = opts.q?.trim().slice(0, 150);
    if (q) params.set("q", q);
    if (opts.status && opts.status !== "all") params.set("status", opts.status);
    if (opts.page && opts.page > 1) params.set("page", String(opts.page));
  } else if (tab === "search") {
    if (opts.photo && uuidPattern.test(opts.photo)) {
      params.set("mode", "shelf");
      params.set("photo", opts.photo);
    } else if (opts.mode === "lookup") {
      params.set("mode", "lookup");
    } else if (opts.mode === "history") {
      params.set("mode", "history");
      if (opts.scope === "all") params.set("scope", "all");
      if (opts.kind && opts.kind !== "all") params.set("kind", opts.kind);
    }
  }

  return `/repository?${params.toString()}`;
}
