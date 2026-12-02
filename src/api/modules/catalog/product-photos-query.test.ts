import assert from "node:assert/strict";
import { test } from "node:test";
import { buildProductPhotosWhere, productPhotoPageQuery } from "./product-photos-query.js";

test("productPhotoPageQuery validates page, q, and status", () => {
  assert.deepEqual(productPhotoPageQuery.parse({}), {
    page: 1,
    status: "all",
  });
  assert.deepEqual(productPhotoPageQuery.parse({ page: "3", q: "  milk  ", status: "ready" }), {
    page: 3,
    q: "milk",
    status: "ready",
  });
  assert.equal(productPhotoPageQuery.safeParse({ page: "0" }).success, false);
  assert.equal(productPhotoPageQuery.safeParse({ status: "unknown" }).success, false);
  assert.equal(productPhotoPageQuery.safeParse({ q: "x".repeat(151) }).success, false);
});

test("buildProductPhotosWhere builds Prisma filters for query and readiness", () => {
  assert.deepEqual(buildProductPhotosWhere(undefined, "all"), {});
  assert.deepEqual(buildProductPhotosWhere("", "ready"), { indexStatus: "INDEXED" });
  assert.deepEqual(buildProductPhotosWhere(undefined, "not-ready"), {
    indexStatus: { not: "INDEXED" },
  });
  assert.deepEqual(buildProductPhotosWhere("sardines", "not-ready"), {
    AND: [
      {
        OR: [
          { name: { contains: "sardines", mode: "insensitive" } },
          { sku: { contains: "sardines", mode: "insensitive" } },
          { brand: { contains: "sardines", mode: "insensitive" } },
        ],
      },
      { indexStatus: { not: "INDEXED" } },
    ],
  });
});
