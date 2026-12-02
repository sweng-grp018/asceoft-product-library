import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canModifySearch,
  recentSearchesQuery,
  resolveSearchWhere,
  sortDetectionMatches,
} from "./search-history.js";

test("recentSearchesQuery defaults to mine and rejects unknown scopes", () => {
  assert.deepEqual(recentSearchesQuery.parse({}), { scope: "mine" });
  assert.deepEqual(recentSearchesQuery.parse({ scope: "all" }), { scope: "all" });
  assert.equal(recentSearchesQuery.safeParse({ scope: "team" }).success, false);
});

test("resolveSearchWhere enforces ADMIN role for all-staff history", () => {
  assert.deepEqual(resolveSearchWhere("mine", { id: "staff-1", role: "STAFF" }), {
    userId: "staff-1",
  });
  assert.equal(resolveSearchWhere("all", { id: "staff-1", role: "STAFF" }), null);
  assert.equal(resolveSearchWhere("all", { id: "public-1", role: "PUBLIC" }), null);
  assert.deepEqual(resolveSearchWhere("all", { id: "admin-1", role: "ADMIN" }), {});
  assert.deepEqual(resolveSearchWhere("mine", { id: "admin-1", role: "ADMIN" }), {
    userId: "admin-1",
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
