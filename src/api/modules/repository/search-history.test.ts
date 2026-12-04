import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canModifySearch,
  encodeProductSearchQuery,
  parseSearchHistoryQuery,
  PRODUCT_SEARCH_PREFIX,
  recentSearchesQuery,
  resolveSearchWhere,
  sortDetectionMatches,
} from "./search-history.js";

test("recentSearchesQuery defaults to mine/all and rejects unknown scopes or kinds", () => {
  assert.deepEqual(recentSearchesQuery.parse({}), { scope: "mine", kind: "all" });
  assert.deepEqual(recentSearchesQuery.parse({ scope: "all", kind: "product" }), {
    scope: "all",
    kind: "product",
  });
  assert.deepEqual(recentSearchesQuery.parse({ kind: "shelf" }), {
    scope: "mine",
    kind: "shelf",
  });
  assert.equal(recentSearchesQuery.safeParse({ scope: "team" }).success, false);
  assert.equal(recentSearchesQuery.safeParse({ kind: "text" }).success, false);
});

test("encodeProductSearchQuery and parseSearchHistoryQuery round-trip product and shelf entries", () => {
  assert.equal(encodeProductSearchQuery("search/u1/abc"), "product:search/u1/abc");
  assert.equal(encodeProductSearchQuery(null), "product:");

  assert.deepEqual(parseSearchHistoryQuery(null), { kind: "SHELF", queryImageKey: null });
  assert.deepEqual(parseSearchHistoryQuery("product:search/u1/abc"), {
    kind: "PRODUCT",
    queryImageKey: "search/u1/abc",
  });
  assert.deepEqual(parseSearchHistoryQuery("product:"), {
    kind: "PRODUCT",
    queryImageKey: null,
  });
});

test("resolveSearchWhere enforces ADMIN role and applies kind filters", () => {
  assert.deepEqual(resolveSearchWhere("mine", { id: "staff-1", role: "STAFF" }), {
    userId: "staff-1",
  });
  assert.equal(resolveSearchWhere("all", { id: "staff-1", role: "STAFF" }), null);
  assert.equal(resolveSearchWhere("all", { id: "public-1", role: "PUBLIC" }), null);
  assert.deepEqual(resolveSearchWhere("all", { id: "admin-1", role: "ADMIN" }), {});
  assert.deepEqual(resolveSearchWhere("mine", { id: "admin-1", role: "ADMIN" }), {
    userId: "admin-1",
  });
  assert.deepEqual(resolveSearchWhere("mine", { id: "staff-1", role: "STAFF" }, "product"), {
    userId: "staff-1",
    query: { startsWith: PRODUCT_SEARCH_PREFIX },
  });
  assert.deepEqual(resolveSearchWhere("all", { id: "admin-1", role: "ADMIN" }, "shelf"), {
    OR: [{ query: null }, { query: { not: { startsWith: PRODUCT_SEARCH_PREFIX } } }],
  });
});

test("canModifySearch allows search owner and any ADMIN", () => {
  assert.equal(canModifySearch("staff-1", { id: "staff-1", role: "STAFF" }), true);
  assert.equal(canModifySearch("staff-2", { id: "staff-1", role: "STAFF" }), false);
  assert.equal(canModifySearch(null, { id: "staff-1", role: "STAFF" }), false);
  assert.equal(canModifySearch("staff-2", { id: "admin-1", role: "ADMIN" }), true);
  assert.equal(canModifySearch(null, { id: "admin-1", role: "ADMIN" }), true);
});

test("sortDetectionMatches orders top-to-bottom, left-to-right without mutating input", () => {
  const input = [
    { id: "m3", boundingBox: [200, 120, 260, 200] },
    { id: "m1", boundingBox: [20, 40, 80, 100] },
    { id: "m2", boundingBox: [140, 40, 190, 100] },
    { id: "m0", boundingBox: "invalid" },
  ];
  const sorted = sortDetectionMatches(input);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ["m1", "m2", "m3", "m0"],
  );
  assert.deepEqual(
    input.map((item) => item.id),
    ["m3", "m1", "m2", "m0"],
  );
});
