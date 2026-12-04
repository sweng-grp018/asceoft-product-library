import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fileTypeFromBuffer } from "file-type";
import { db } from "../../lib/db.js";
import {
  authenticate,
  requireMinRole,
  requirePermission,
  type AuthenticatedRequest,
} from "../../lib/auth.js";
import { IMAGE_TYPES, uploadUrl, readImage, viewUrl, deleteImage } from "../../lib/storage.js";
import { detectionResult, MATCH_THRESHOLD } from "../../lib/ai.js";
import { inferenceRequest } from "../../lib/inference.js";
import { config } from "../../lib/config.js";
import { findImageMatches } from "../catalog/image-matches.js";
import {
  parseSearchHistoryQuery,
  recentSearchesQuery,
  resolveSearchWhere,
  sortDetectionMatches,
} from "./search-history.js";

export const repositoryRoutes = Router();
repositoryRoutes.use(authenticate, requireMinRole("STAFF"));
const id = z.uuid();
const inputSchema = z.object({
  contentType: z.enum(IMAGE_TYPES),
  capturedAt: z.iso.datetime().optional(),
});

repositoryRoutes.get("/", async (_req, res) => {
  const images = await db.repositoryImage.findMany({
    select: { id: true, objectKey: true, contentType: true, capturedAt: true, createdAt: true },
    take: 50,
    orderBy: { createdAt: "desc" },
  });
  res.json({
    serverInferenceEnabled: Boolean(config.AI_SERVICE_URL),
    images: await Promise.all(
      images.map(async ({ objectKey, ...image }) => ({ ...image, url: await viewUrl(objectKey) })),
    ),
  });
});

repositoryRoutes.post("/", async (req, res) => {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid image metadata" });
    return;
  }
  const { contentType } = parsed.data;
  const imageId = randomUUID();
  const objectKey = `shelf/${imageId}`;
  res.status(201).json({
    imageId,
    objectKey,
    uploadUrl: await uploadUrl(objectKey, contentType),
    method: "PUT",
    expiresIn: 300,
    maxBytes: 10 * 1024 * 1024,
  });
});

repositoryRoutes.post("/:id/complete", async (req, res) => {
  const imageId = id.safeParse(req.params.id);
  const input = inputSchema.safeParse(req.body);
  if (!imageId.success || !input.success) {
    res.status(400).json({ error: "Invalid photo details." });
    return;
  }
  const objectKey = `shelf/${imageId.data}`;
  const { bytes } = await readImage(objectKey);
  const type = await fileTypeFromBuffer(bytes);
  if (type?.mime !== input.data.contentType) {
    res.status(422).json({ error: "This file is not a valid photo." });
    return;
  }
  const { capturedAt, ...metadata } = input.data;
  await db.repositoryImage.upsert({
    where: { id: imageId.data },
    create: {
      id: imageId.data,
      objectKey,
      ...metadata,
      ...(capturedAt ? { capturedAt: new Date(capturedAt) } : {}),
    },
    update: {},
  });
  res.status(201).json({ imageId: imageId.data });
});

repositoryRoutes.delete("/:id", requirePermission("repository:delete"), async (req, res) => {
  const imageId = id.safeParse(req.params.id);
  if (!imageId.success) {
    res.status(400).json({ error: "Invalid photo." });
    return;
  }
  const image = await db.repositoryImage.findUnique({ where: { id: imageId.data } });
  if (!image) {
    res.status(404).json({ error: "Photo not found." });
    return;
  }
  await deleteImage(image.objectKey);
  await db.repositoryImage.deleteMany({ where: { id: image.id } });
  res.status(204).end();
});

repositoryRoutes.post("/:id/analyze", async (req: AuthenticatedRequest, res) => {
  const parsed = id.safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }
  const aiRequest = inferenceRequest();
  const image = await db.repositoryImage.findUnique({ where: { id: parsed.data } });
  if (!image) {
    res.status(404).json({ error: "Image not found" });
    return;
  }
  const result = detectionResult.safeParse(
    await aiRequest<unknown>("/detect", {
      objectKey: image.objectKey,
      contentType: image.contentType,
    }),
  );
  if (!result.success) {
    res.status(502).json({ error: "Invalid detection response" });
    return;
  }
  const detection = result.data;
  const nearest = await findImageMatches(
    detection.detections.map((d) => d.embedding),
    1,
  );
  const nearestByDetection = new Map(nearest.map((match) => [match.queryIndex, match]));
  const matches = detection.detections.map((d, index) => {
    const match = nearestByDetection.get(index);
    return {
      productId: match && match.similarity >= MATCH_THRESHOLD ? match.productId : null,
      boundingBox: d.boundingBox,
      detectorScore: d.detectorScore,
      similarityScore: match?.similarity ?? null,
    };
  });
  const history = await db.searchHistory.create({
    data: {
      imageId: image.id,
      userId: req.viewer!.id,
      matches: { create: matches },
    },
    include: {
      matches: {
        include: { product: { select: { id: true, name: true, sku: true } } },
      },
    },
  });
  res.json({
    searchId: history.id,
    imageUrl: await viewUrl(image.objectKey),
    width: detection.width,
    height: detection.height,
    detectorModel: detection.detectorModel,
    matches: sortDetectionMatches(history.matches),
  });
});

repositoryRoutes.get("/searches/recent", async (req: AuthenticatedRequest, res) => {
  const query = recentSearchesQuery.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid search filter" });
    return;
  }
  const where = resolveSearchWhere(query.data.scope, req.viewer!, query.data.kind);
  if (!where) {
    res.status(403).json({ error: "Manager access required" });
    return;
  }
  const rows = await db.searchHistory.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      image: { select: { id: true, objectKey: true, createdAt: true } },
      user: { select: { id: true, name: true } },
      matches: {
        include: { product: { select: { id: true, name: true, sku: true } } },
      },
    },
  });
  const parsedRows = rows.map((row) => ({
    row,
    ...parseSearchHistoryQuery(row.query),
  }));
  const uniqueKeys = Array.from(
    new Set(
      parsedRows
        .map(({ row, queryImageKey }) => row.image?.objectKey ?? queryImageKey)
        .filter((key): key is string => Boolean(key)),
    ),
  );
  const signedEntries = await Promise.all(
    uniqueKeys.map(async (key) => [key, await viewUrl(key).catch(() => null)] as const),
  );
  const signedUrls = new Map<string, string>(
    signedEntries.filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
  res.json({
    searches: parsedRows.map(({ row, kind, queryImageKey }) => {
      const objectKey = row.image?.objectKey ?? queryImageKey;
      return {
        id: row.id,
        kind,
        createdAt: row.createdAt,
        imageId: row.imageId,
        imageUrl: objectKey ? (signedUrls.get(objectKey) ?? null) : null,
        imageCreatedAt: row.image?.createdAt ?? null,
        user: row.user,
        matches: sortDetectionMatches(row.matches),
      };
    }),
  });
});

repositoryRoutes.patch(
  "/searches/:searchId/matches/:matchId",
  requirePermission("matches:correct"),
  async (req: AuthenticatedRequest, res) => {
    const searchId = id.safeParse(req.params.searchId);
    const matchId = id.safeParse(req.params.matchId);
    const payload = z.object({ productId: id.nullable() }).safeParse(req.body);
    if (!searchId.success || !matchId.success || !payload.success) {
      res.status(400).json({ error: "Invalid correction" });
      return;
    }
    const match = await db.detectionMatch.findFirst({
      where: { id: matchId.data, searchHistoryId: searchId.data },
      select: { id: true },
    });
    if (!match) {
      res.status(404).json({ error: "Match not found" });
      return;
    }
    if (
      payload.data.productId &&
      !(await db.product.findUnique({ where: { id: payload.data.productId } }))
    ) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    res.json({
      match: await db.detectionMatch.update({
        where: { id: matchId.data },
        data: { productId: payload.data.productId, manuallySet: true },
        include: { product: { select: { id: true, name: true, sku: true } } },
      }),
    });
  },
);
