import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";

export const productPhotoStatuses = ["all", "ready", "not-ready"] as const;
export type ProductPhotoStatus = (typeof productPhotoStatuses)[number];

export const productPhotoPageQuery = z.object({
  page: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(10000))
    .default(1),
  q: z.string().trim().max(150).optional(),
  status: z.enum(productPhotoStatuses).default("all"),
});

export function buildProductPhotosWhere(
  q: string | undefined,
  status: ProductPhotoStatus,
): Prisma.ProductWhereInput {
  const filters: Prisma.ProductWhereInput[] = [];
  if (q) {
    filters.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { brand: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (status === "ready") {
    filters.push({ indexStatus: "INDEXED" });
  } else if (status === "not-ready") {
    filters.push({ indexStatus: { not: "INDEXED" } });
  }
  if (filters.length === 0) return {};
  if (filters.length === 1) return filters[0]!;
  return { AND: filters };
}
