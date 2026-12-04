import { z } from "zod";
import type { Prisma, UserRole } from "../../generated/prisma/client.js";

export const PRODUCT_SEARCH_PREFIX = "product:";
export type SearchKind = "SHELF" | "PRODUCT";

export const recentSearchesQuery = z.object({
  scope: z.enum(["mine", "all"]).default("mine"),
  kind: z.enum(["all", "shelf", "product"]).default("all"),
});

export type SearchScope = z.infer<typeof recentSearchesQuery>["scope"];
export type SearchKindFilter = z.infer<typeof recentSearchesQuery>["kind"];

export function encodeProductSearchQuery(objectKey: string | null) {
  return `${PRODUCT_SEARCH_PREFIX}${objectKey ?? ""}`;
}

export function parseSearchHistoryQuery(query: string | null): {
  kind: SearchKind;
  queryImageKey: string | null;
} {
  if (query?.startsWith(PRODUCT_SEARCH_PREFIX)) {
    const key = query.slice(PRODUCT_SEARCH_PREFIX.length);
    return { kind: "PRODUCT", queryImageKey: key || null };
  }
  return { kind: "SHELF", queryImageKey: null };
}

export function resolveSearchWhere(
  scope: SearchScope,
  viewer: { id: string; role: UserRole },
  kind: SearchKindFilter = "all",
): Prisma.SearchHistoryWhereInput | null {
  if (scope === "all" && viewer.role !== "ADMIN") return null;

  const ownerFilter: Prisma.SearchHistoryWhereInput = scope === "all" ? {} : { userId: viewer.id };

  if (kind === "product") {
    return { ...ownerFilter, query: { startsWith: PRODUCT_SEARCH_PREFIX } };
  }
  if (kind === "shelf") {
    return {
      ...ownerFilter,
      OR: [{ query: null }, { query: { not: { startsWith: PRODUCT_SEARCH_PREFIX } } }],
    };
  }
  return ownerFilter;
}

export function canModifySearch(
  searchUserId: string | null,
  viewer: { id: string; role: UserRole },
) {
  return viewer.role === "ADMIN" || (searchUserId !== null && searchUserId === viewer.id);
}

type SortableMatch = { id: string; boundingBox: unknown };

function boxOrigin(boundingBox: unknown): [number, number] {
  if (
    Array.isArray(boundingBox) &&
    boundingBox.length === 4 &&
    boundingBox.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    return [boundingBox[0], boundingBox[1]];
  }
  return [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
}

/** Sort detections in reading order so item numbers stay stable after updates. */
export function sortDetectionMatches<T extends SortableMatch>(matches: T[]): T[] {
  return [...matches].sort((a, b) => {
    const [ax, ay] = boxOrigin(a.boundingBox);
    const [bx, by] = boxOrigin(b.boundingBox);
    if (ay !== by) return ay - by;
    if (ax !== bx) return ax - bx;
    return a.id.localeCompare(b.id);
  });
}
