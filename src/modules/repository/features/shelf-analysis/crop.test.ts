import test from "node:test";
import assert from "node:assert/strict";
import { computeCropMetrics } from "./crop";

test("computes percentage offsets and ratios for a landscape crop", () => {
  const metrics = computeCropMetrics([100, 50, 300, 150], 1000, 500);
  assert.ok(metrics);
  assert.equal(metrics.aspectRatio, 2);
  assert.equal(metrics.isWide, true);
  assert.equal(metrics.imgWidthPct, 500);
  assert.equal(metrics.imgHeightPct, 500);
  assert.equal(metrics.leftPct, -50);
  assert.equal(metrics.topPct, -50);
});

test("computes percentage offsets and ratios for a portrait crop", () => {
  const metrics = computeCropMetrics([200, 100, 300, 400], 800, 600);
  assert.ok(metrics);
  assert.ok(Math.abs(metrics.aspectRatio - 1 / 3) < 1e-6);
  assert.equal(metrics.isWide, false);
  assert.equal(metrics.imgWidthPct, 800);
  assert.equal(metrics.imgHeightPct, 200);
  assert.equal(metrics.leftPct, -200);
  assert.ok(Math.abs(metrics.topPct - -100 / 3) < 1e-6);
});

test("handles full-frame [0, 0, 1, 1] bounding box", () => {
  const metrics = computeCropMetrics([0, 0, 1, 1], 1, 1);
  assert.deepEqual(metrics, {
    aspectRatio: 1,
    isWide: true,
    imgWidthPct: 100,
    imgHeightPct: 100,
    leftPct: 0,
    topPct: 0,
  });
});

test("clamps out-of-bounds coordinates", () => {
  const metrics = computeCropMetrics([-20, -10, 1200, 600], 1000, 500);
  assert.deepEqual(metrics, {
    aspectRatio: 2,
    isWide: true,
    imgWidthPct: 100,
    imgHeightPct: 100,
    leftPct: 0,
    topPct: 0,
  });
});

test("returns null for invalid dimensions or zero-area boxes", () => {
  assert.equal(computeCropMetrics([10, 10, 10, 20], 100, 100), null);
  assert.equal(computeCropMetrics([10, 10, 5, 20], 100, 100), null);
  assert.equal(computeCropMetrics([0, 0, 10], 100, 100), null);
  assert.equal(computeCropMetrics([0, 0, 10, 10], 0, 100), null);
  assert.equal(computeCropMetrics([0, 0, 10, 10], undefined, 100), null);
});
