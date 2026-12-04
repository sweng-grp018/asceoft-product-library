import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fileTypeFromBuffer } from "file-type";
import { rateLimit } from "express-rate-limit";
import { db } from "../../lib/db.js";
import {
  authenticate,
  hasMinRole,
  requirePermission,
  type AuthenticatedRequest,
} from "../../lib/auth.js";
import {
  IMAGE_TYPES,
  newImageKey,
  uploadUrl,
  readImage,
  viewUrl,
  deleteImage,
  stageSearchImage,
} from "../../lib/storage.js";
import {
  AiInferenceError,
  detectionResult,
  embeddingResult,
  MATCH_THRESHOLD,
  ServerInferenceUnavailableError,
  type PhotoReference,
} from "../../lib/ai.js";
import { inferenceRequest } from "../../lib/inference.js";
import { config } from "../../lib/config.js";
import { findImageMatches } from "./image-matches.js";
import { encodeProductSearchQuery } from "../repository/search-history.js";
import { Prisma } from "../../generated/prisma/client.js";
import { productSorts, type ProductSort } from "./product-sort.js";
import { buildProductPhotosWhere, productPhotoPageQuery } from "./product-photos-query.js";
import {
  generateProductCode,
  isProductCodeConflict,
  productCodeAttempts,
  signProductCode,
  verifyProductCode,
} from "./product-code.js";

type MatchedProduct = {
  productId: string;
  name: string;
  sku: string;
  brand: string | null;
  imageUrl: string | null;
};

type ImageSearchDetection = {
  source: "detection" | "whole-image";
  boundingBox: [number, number, number, number];
  similarity: number | null;
  product: MatchedProduct | null;
};

export const catalogRoutes = Router();
const activeReference = { archivedAt: null };
const productListImages = {
  where: activeReference,
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  select: { id: true, isPrimary: true, objectKey: true },
} satisfies Prisma.Product$imagesArgs;

async function withProductThumbnail({
  catalogImageKey,
  images,
  ...product
}: Prisma.ProductGetPayload<{ include: { images: typeof productListImages } }>) {
  const key = catalogImageKey ?? images[0]?.objectKey;
  return {
    ...product,
    images: images.map(({ objectKey: _objectKey, ...image }) => image),
    imageUrl: key ? await viewUrl(key).catch(() => null) : null,
  };
}

catalogRoutes.get(
  "/summary",
  authenticate,
  requirePermission("dashboard:view"),
  async (_req, res) => {
    const [total, statuses, recent] = await Promise.all([
      db.product.count(),
      db.product.groupBy({ by: ["indexStatus"], _count: { _all: true } }),
      db.product.findMany({
        take: 5,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        include: { images: productListImages },
      }),
    ]);
    res.json({
      total,
      ready: statuses.find((row) => row.indexStatus === "INDEXED")?._count._all ?? 0,
      recent: await Promise.all(recent.map(withProductThumbnail)),
    });
  },
);
const id = z.uuid();
const productInput = z.strictObject({
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(100).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(5000).optional().nullable(),
});
const productCreateInput = z.strictObject({
  ...productInput.shape,
  codeToken: z.string().min(1).max(2048).optional(),
});
const uploadInput = z.object({ contentType: z.enum(IMAGE_TYPES) });
const MAX_SEARCH_IMAGE_BYTES = 3 * 1024 * 1024;
const inlineSearchInput = z.object({
  contentType: z.enum(IMAGE_TYPES),
  imageBase64: z
    .base64()
    .min(4)
    .max(Math.ceil(MAX_SEARCH_IMAGE_BYTES / 3) * 4),
});
const uploadedSearchInput = z.strictObject({
  uploadId: id,
  contentType: z.enum(IMAGE_TYPES),
});
const searchUploadInput = z.strictObject({
  contentType: z.enum(IMAGE_TYPES),
  size: z.int().min(1).max(MAX_SEARCH_IMAGE_BYTES),
});
const imageSearchInput = z.union([uploadedSearchInput, inlineSearchInput]);
const searchImageKey = (userId: string, uploadId: string) => `search/${userId}/${uploadId}`;

catalogRoutes.get("/image-search/status", (_req, res) => {
  res.json({ enabled: Boolean(config.AI_SERVICE_URL) });
});

catalogRoutes.post(
  "/image-search/upload",
  authenticate,
  requirePermission("ai:search"),
  rateLimit({
    windowMs: 60_000,
    limit: 6,
    keyGenerator: (req: AuthenticatedRequest) => req.viewer!.id,
    message: { error: "Too many photo uploads. Try again in a minute." },
  }),
  async (req: AuthenticatedRequest, res) => {
    if (!config.AI_SERVICE_URL) throw new ServerInferenceUnavailableError();
    const input = searchUploadInput.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Choose a JPG, PNG or WebP photo up to 3 MB." });
      return;
    }
    if (!config.AI_SERVICE_SECRET) {
      res.json({ upload: null });
      return;
    }
    const uploadId = randomUUID();
    const objectKey = searchImageKey(req.viewer!.id, uploadId);
    const url = await uploadUrl(objectKey, input.data.contentType, input.data.size);
    res.status(201).json({ upload: { uploadId, url } });
  },
);

catalogRoutes.post(
  "/image-search",
  authenticate,
  requirePermission("ai:search"),
  rateLimit({
    windowMs: 60_000,
    limit: 6,
    keyGenerator: (req: AuthenticatedRequest) => req.viewer!.id,
    message: { error: "Too many photo searches. Try again in a minute." },
  }),
  async (req: AuthenticatedRequest, res) => {
    const infer = inferenceRequest();
    const input = imageSearchInput.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Choose a JPG, PNG or WebP photo up to 3 MB." });
      return;
    }
    const { contentType } = input.data;
    const persistHistory = hasMinRole(req.viewer!.role, "STAFF");
    let image: Buffer | PhotoReference;
    let inlineBytes: Buffer | null = null;
    let stagedObjectKey: string | null = null;
    if ("uploadId" in input.data) {
      stagedObjectKey = searchImageKey(req.viewer!.id, input.data.uploadId);
      image = { objectKey: stagedObjectKey, contentType };
    } else {
      const bytes = Buffer.from(input.data.imageBase64, "base64");
      const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
      if (bytes.length > MAX_SEARCH_IMAGE_BYTES || detected?.mime !== contentType) {
        res.status(422).json({ error: "This file is not a valid photo up to 3 MB." });
        return;
      }
      inlineBytes = bytes;
      image = bytes;
      if (config.AI_SERVICE_SECRET) {
        stagedObjectKey = searchImageKey(req.viewer!.id, randomUUID());
        await stageSearchImage(stagedObjectKey, bytes, contentType);
        image = { objectKey: stagedObjectKey, contentType };
      }
    }

    let result: {
      width: number;
      height: number;
      detections: ImageSearchDetection[];
      searchId?: string;
    };
    let keepStagedObject = false;
    try {
      const detectedResult = detectionResult.safeParse(await infer<unknown>("/detect", image));
      if (!detectedResult.success) {
        throw new AiInferenceError("The photo search service returned an invalid result.");
      }

      const { width, height, detections: rawDetections } = detectedResult.data;
      let detections: ImageSearchDetection[] = [];
      let historyMatches: Array<{
        productId: string | null;
        boundingBox: [number, number, number, number];
        detectorScore: number;
        similarityScore: number | null;
      }> = [];

      if (rawDetections.length > 0) {
        const nearest = await findImageMatches(
          rawDetections.map((d) => d.embedding),
          1,
        );
        const nearestByIndex = new Map(nearest.map((m) => [m.queryIndex, m]));

        const qualifyingProductIds = Array.from(
          new Set(nearest.filter((m) => m.similarity >= MATCH_THRESHOLD).map((m) => m.productId)),
        );

        const dbProducts = qualifyingProductIds.length
          ? await db.product.findMany({
              where: { id: { in: qualifyingProductIds } },
              select: {
                id: true,
                catalogImageKey: true,
                images: {
                  where: activeReference,
                  orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
                  take: 1,
                  select: { objectKey: true },
                },
              },
            })
          : [];

        const imageUrlByProductId = new Map<string, string | null>();
        await Promise.all(
          dbProducts.map(async (product) => {
            const key = product.catalogImageKey ?? product.images[0]?.objectKey;
            imageUrlByProductId.set(product.id, key ? await viewUrl(key).catch(() => null) : null);
          }),
        );

        detections = rawDetections.map((d, index) => {
          const match = nearestByIndex.get(index);
          if (match && match.similarity >= MATCH_THRESHOLD) {
            return {
              source: "detection" as const,
              boundingBox: d.boundingBox,
              similarity: match.similarity,
              product: {
                productId: match.productId,
                name: match.name,
                sku: match.sku,
                brand: match.brand,
                imageUrl: imageUrlByProductId.get(match.productId) ?? null,
              },
            };
          }
          return {
            source: "detection" as const,
            boundingBox: d.boundingBox,
            similarity: null,
            product: null,
          };
        });

        historyMatches = rawDetections.map((d, index) => {
          const match = nearestByIndex.get(index);
          return {
            productId: match && match.similarity >= MATCH_THRESHOLD ? match.productId : null,
            boundingBox: d.boundingBox,
            detectorScore: d.detectorScore,
            similarityScore: match?.similarity ?? null,
          };
        });
      } else {
        const embedded = embeddingResult.safeParse(await infer<unknown>("/embed", image));
        if (!embedded.success) {
          throw new AiInferenceError("The photo search service returned an invalid result.");
        }

        const [top] = await findImageMatches([embedded.data.embedding], 1);
        if (top && top.similarity >= MATCH_THRESHOLD) {
          const dbProduct = await db.product.findUnique({
            where: { id: top.productId },
            select: {
              id: true,
              catalogImageKey: true,
              images: {
                where: activeReference,
                orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
                take: 1,
                select: { objectKey: true },
              },
            },
          });
          const key = dbProduct?.catalogImageKey ?? dbProduct?.images[0]?.objectKey;
          const imageUrl = key ? await viewUrl(key).catch(() => null) : null;

          detections = [
            {
              source: "whole-image" as const,
              boundingBox: [0, 0, width, height],
              similarity: top.similarity,
              product: {
                productId: top.productId,
                name: top.name,
                sku: top.sku,
                brand: top.brand,
                imageUrl,
              },
            },
          ];
          historyMatches = [
            {
              productId: top.productId,
              boundingBox: [0, 0, width, height],
              detectorScore: 1,
              similarityScore: top.similarity,
            },
          ];
        } else {
          detections = [];
          historyMatches = [];
        }
      }

      let searchId: string | undefined;
      if (persistHistory) {
        if (!stagedObjectKey && inlineBytes) {
          const objectKey = searchImageKey(req.viewer!.id, randomUUID());
          try {
            await stageSearchImage(objectKey, inlineBytes, contentType);
            stagedObjectKey = objectKey;
          } catch {
            console.warn("Could not store product search photo for history");
          }
        }
        const history = await db.searchHistory.create({
          data: {
            userId: req.viewer!.id,
            query: encodeProductSearchQuery(stagedObjectKey),
            matches: { create: historyMatches },
          },
          select: { id: true },
        });
        searchId = history.id;
        if (stagedObjectKey) keepStagedObject = true;
      }

      result = { width, height, detections, ...(searchId ? { searchId } : {}) };
    } finally {
      if (!keepStagedObject && stagedObjectKey) {
        await deleteImage(stagedObjectKey, AbortSignal.timeout(2000)).catch(() => {
          console.warn("Could not remove temporary search photo");
        });
      }
    }
    res.json(result);
  },
);

const productOrder: Record<ProductSort, Prisma.ProductOrderByWithRelationInput> = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  "name-asc": { name: "asc" },
  "name-desc": { name: "desc" },
};

catalogRoutes.get("/", async (req, res) => {
  const parsed = z
    .object({
      q: z.string().max(150).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
      sort: z.enum(productSorts).default("newest"),
    })
    .safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query" });
    return;
  }
  const { q, page, pageSize, sort } = parsed.data;
  const where = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { sku: { contains: q, mode: "insensitive" as const } },
          { brand: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};
  const [products, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: [productOrder[sort], { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { images: productListImages },
    }),
    db.product.count({ where }),
  ]);
  res.json({
    products: await Promise.all(products.map(withProductThumbnail)),
    total,
    page,
    pageSize,
  });
});

const productPhotosPageSize = 12;

catalogRoutes.get(
  "/photos",
  authenticate,
  requirePermission("catalog:internal"),
  async (req, res) => {
    const parsed = productPhotoPageQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid page." });
      return;
    }

    const where = buildProductPhotosWhere(parsed.data.q, parsed.data.status);
    const [total, catalogTotal, ready] = await Promise.all([
      db.product.count({ where }),
      db.product.count(),
      db.product.count({ where: { indexStatus: "INDEXED" } }),
    ]);
    const page = Math.min(parsed.data.page, Math.max(1, Math.ceil(total / productPhotosPageSize)));
    const products = await db.product.findMany({
      where,
      orderBy: [productOrder.newest, { id: "asc" }],
      skip: (page - 1) * productPhotosPageSize,
      take: productPhotosPageSize,
      select: {
        id: true,
        sku: true,
        name: true,
        brand: true,
        category: true,
        indexStatus: true,
        catalogImageKey: true,
        _count: { select: { images: { where: activeReference } } },
        images: {
          where: activeReference,
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }],
          take: 3,
          select: { id: true, objectKey: true },
        },
      },
    });
    res.set("Cache-Control", "private, no-store").json({
      products: await Promise.all(
        products.map(async ({ images, catalogImageKey, _count, ...product }) => ({
          ...product,
          photoCount: _count.images,
          photos: await Promise.all(
            images.map(async ({ id, objectKey }) => ({
              id,
              url: await viewUrl(objectKey).catch(() => null),
            })),
          ),
          catalogPhoto:
            !images.length && catalogImageKey
              ? { id: product.id, url: await viewUrl(catalogImageKey).catch(() => null) }
              : null,
        })),
      ),
      total,
      catalogTotal,
      ready,
      page,
      pageSize: productPhotosPageSize,
    });
  },
);

catalogRoutes.get("/:id", async (req, res) => {
  const parsed = id.safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }
  const product = await db.product.findUnique({
    where: { id: parsed.data },
    include: {
      images: {
        where: activeReference,
        orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
        select: {
          id: true,
          isPrimary: true,
          contentType: true,
          embeddingModel: true,
          objectKey: true,
        },
      },
    },
  });
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  const { catalogImageKey, ...details } = product;
  const [catalogImageUrl, photos] = await Promise.all([
    catalogImageKey ? viewUrl(catalogImageKey).catch(() => null) : null,
    Promise.all(
      details.images.map(async (image) => ({
        id: image.id,
        url: await viewUrl(image.objectKey).catch(() => null),
      })),
    ),
  ]);
  res.json({
    product: {
      ...details,
      images: details.images.map(({ objectKey: _objectKey, ...image }) => image),
    },
    catalogImageUrl,
    photos,
    serverInferenceEnabled: Boolean(config.AI_SERVICE_URL),
  });
});

catalogRoutes.post(
  "/code-preview",
  authenticate,
  requirePermission("products:create"),
  async (req: AuthenticatedRequest, res) => {
    for (let attempt = 0; attempt < productCodeAttempts; attempt++) {
      const code = generateProductCode();
      const exists = await db.product.findUnique({ where: { sku: code }, select: { id: true } });
      if (!exists) {
        const token = await signProductCode(code, req.viewer!.id);
        res.set("Cache-Control", "private, no-store").json({ code, token });
        return;
      }
    }
    res.status(503).json({ error: "Could not assign a product code. Try again." });
  },
);

catalogRoutes.post(
  "/",
  authenticate,
  requirePermission("products:create"),
  async (req: AuthenticatedRequest, res) => {
    const input = productCreateInput.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: "Invalid product", details: input.error.flatten() });
      return;
    }
    const { codeToken, ...details } = input.data;
    let previewCode: string | undefined;
    if (codeToken) {
      try {
        previewCode = await verifyProductCode(codeToken, req.viewer!.id);
      } catch {
        res.status(409).json({ error: "This product code could not be used. Get a new code." });
        return;
      }
    }

    for (let attempt = 0; attempt < productCodeAttempts; attempt++) {
      const sku = previewCode ?? generateProductCode();
      try {
        const product = await db.product.create({ data: { ...details, sku } });
        res.status(201).json({ product });
        return;
      } catch (error) {
        if (!isProductCodeConflict(error)) throw error;
        // The unique index protects concurrent creates. Keep the preview and save in sync.
        if (previewCode) {
          res.status(409).json({ error: "That product code was taken. Get a new code." });
          return;
        }
      }
    }
    res.status(503).json({ error: "Could not assign a product code. Try again." });
  },
);

catalogRoutes.patch("/:id", authenticate, requirePermission("products:edit"), async (req, res) => {
  const input = productInput
    .partial()
    .refine((x) => Object.keys(x).length > 0)
    .safeParse(req.body);
  const productId = id.safeParse(req.params.id);
  if (!input.success || !productId.success) {
    res.status(400).json({ error: "Invalid product update" });
    return;
  }
  const exists = await db.product.findUnique({ where: { id: productId.data } });
  if (!exists) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({
    product: await db.product.update({ where: { id: productId.data }, data: input.data }),
  });
});

catalogRoutes.delete(
  "/:id",
  authenticate,
  requirePermission("products:delete"),
  async (req, res) => {
    const productId = id.safeParse(req.params.id);
    if (!productId.success) {
      res.status(400).json({ error: "Invalid ID" });
      return;
    }
    const existing = await db.product.findUnique({ where: { id: productId.data } });
    if (!existing) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    await db.product.delete({ where: { id: productId.data } });
    res.status(204).end();
  },
);

catalogRoutes.post(
  "/:id/images",
  authenticate,
  requirePermission("reference-images:manage"),
  async (req, res) => {
    const input = uploadInput.safeParse(req.body);
    const productId = id.safeParse(req.params.id);
    if (!input.success || !productId.success) {
      res.status(400).json({ error: "Invalid image registration" });
      return;
    }
    const existing = await db.product.findUnique({ where: { id: productId.data } });
    if (!existing) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const objectKey = newImageKey("reference", productId.data);
    res.status(201).json({
      objectKey,
      uploadUrl: await uploadUrl(objectKey, input.data.contentType),
      method: "PUT",
      expiresIn: 300,
      maxBytes: 10 * 1024 * 1024,
    });
  },
);

catalogRoutes.post(
  "/:id/images/complete",
  authenticate,
  requirePermission("reference-images:manage"),
  async (req, res) => {
    const productId = id.safeParse(req.params.id);
    const input = z
      .object({ objectKey: z.string(), contentType: z.enum(IMAGE_TYPES) })
      .safeParse(req.body);
    if (
      !productId.success ||
      !input.success ||
      !input.data.objectKey.startsWith(`reference/${productId.data}/`) ||
      !id.safeParse(input.data.objectKey.split("/")[2]).success ||
      input.data.objectKey.split("/").length !== 3
    ) {
      res.status(400).json({ error: "Invalid photo." });
      return;
    }
    if (!(await db.product.findUnique({ where: { id: productId.data }, select: { id: true } }))) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const { bytes } = await readImage(input.data.objectKey);
    const detected = await fileTypeFromBuffer(bytes);
    if (detected?.mime !== input.data.contentType) {
      res.status(422).json({ error: "This file is not a valid photo." });
      return;
    }
    const [image] = await db.$transaction([
      db.referenceImage.upsert({
        where: { objectKey: input.data.objectKey },
        create: {
          productId: productId.data,
          objectKey: input.data.objectKey,
          contentType: input.data.contentType,
        },
        update: {},
      }),
      db.product.update({
        where: { id: productId.data },
        data: { indexStatus: "PENDING", indexError: null },
      }),
    ]);
    res.status(201).json({ image: { id: image.id } });
  },
);

catalogRoutes.get(
  "/:id/images",
  authenticate,
  requirePermission("catalog:internal"),
  async (req, res) => {
    const productId = id.safeParse(req.params.id);
    if (!productId.success) {
      res.status(400).json({ error: "Invalid product." });
      return;
    }
    const images = await db.referenceImage.findMany({
      where: { productId: productId.data, ...activeReference },
      select: { id: true, objectKey: true },
      take: 100,
    });
    res.json({
      images: await Promise.all(
        images.map(async (image) => ({ id: image.id, url: await viewUrl(image.objectKey) })),
      ),
    });
  },
);

catalogRoutes.delete(
  "/:id/images/:imageId",
  authenticate,
  requirePermission("reference-images:manage"),
  async (req, res) => {
    const productId = id.safeParse(req.params.id);
    const imageId = id.safeParse(req.params.imageId);
    if (!productId.success || !imageId.success) {
      res.status(400).json({ error: "Invalid reference photo." });
      return;
    }
    const image = await db.referenceImage.findFirst({
      where: { id: imageId.data, productId: productId.data, ...activeReference },
      select: { id: true, objectKey: true },
    });
    if (!image) {
      res.status(404).json({ error: "Reference photo not found." });
      return;
    }
    await deleteImage(image.objectKey);
    await db.$transaction(async (tx) => {
      await tx.referenceImage.deleteMany({ where: { id: image.id } });
      const remaining = await tx.referenceImage.count({
        where: { productId: productId.data, ...activeReference },
      });
      if (remaining === 0) {
        await tx.product.update({
          where: { id: productId.data },
          data: { indexStatus: "PENDING", indexError: null },
        });
      }
    });
    res.status(204).end();
  },
);

catalogRoutes.post(
  "/:id/index",
  authenticate,
  requirePermission("indexing:run"),
  async (req, res) => {
    const productId = id.safeParse(req.params.id);
    if (!productId.success) {
      res.status(400).json({ error: "Invalid ID" });
      return;
    }
    const aiRequest = inferenceRequest();
    const product = await db.product.findUnique({
      where: { id: productId.data },
      include: { images: { where: activeReference } },
    });
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (!product.images.length) {
      res.status(422).json({ error: "Add reference images first" });
      return;
    }
    if (product.indexStatus === "PROCESSING") {
      res.status(409).json({ error: "Already indexing" });
      return;
    }
    await db.product.update({
      where: { id: product.id },
      data: { indexStatus: "PROCESSING", indexError: null },
    });
    try {
      const updates: Array<{ id: string; embedding: number[]; model: string }> = [];
      for (const image of product.images) {
        const result = embeddingResult.parse(
          await aiRequest<unknown>("/embed", {
            objectKey: image.objectKey,
            contentType: image.contentType,
          }),
        );
        updates.push({ id: image.id, embedding: result.embedding, model: result.model });
      }
      await db.$transaction(async (tx) => {
        for (const update of updates) {
          await tx.referenceImage.update({
            where: { id: update.id },
            data: { embedding: update.embedding, embeddingModel: update.model },
          });
        }
        await tx.product.update({ where: { id: product.id }, data: { indexStatus: "INDEXED" } });
      });
      res.json({ productId: product.id, indexedImages: updates.length, status: "INDEXED" });
    } catch (error) {
      await db.product.update({
        where: { id: product.id },
        data: {
          indexStatus: "FAILED",
          indexError: error instanceof Error ? error.message.slice(0, 300) : "Unknown error",
        },
      });
      res
        .status(502)
        .json({ error: "Indexing failed; retry after checking uploaded images and AI service" });
    }
  },
);
