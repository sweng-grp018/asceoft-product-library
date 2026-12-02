import { z } from "zod";
import type { UserRole } from "../../generated/prisma/client.js";

export const recentSearchesQuery = z.object({
  scope: z.enum(["mine", "all"]).default("mine"),
});

export type SearchScope = z.infer<typeof recentSearchesQuery>["scope"];

export function resolveSearchWhere(scope: SearchScope, viewer: { id: string; role: UserRole }) {
  if (scope === "all") {
    if (viewer.role !== "ADMIN") return null;
    return {};
  }
  return { userId: viewer.id };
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
