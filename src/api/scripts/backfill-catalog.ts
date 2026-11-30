import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import axios from "axios";
import { z } from "zod";
import { config } from "../lib/config.js";
import { db } from "../lib/db.js";
import { MAX_IMAGE_BYTES, saveCatalogImage } from "../lib/storage.js";
import groceries from "../../modules/catalog/grocery-products.json" with { type: "json" };
import catalogSources from "./catalog-sources.json" with { type: "json" };

const { values } = parseArgs({
  options: {
    apply: { type: "boolean" },
    "image-directory": { type: "string" },
    "archive-references": { type: "string" },
  },
});
const sourceBySku = new Map(catalogSources.map((source) => [source.sku, source]));

async function imageBytes(sku: string, imageUrl: string) {
  if (values["image-directory"]) {
    return readFile(join(values["image-directory"], `${sku}.webp`));
  }
  const response = await axios.get<ArrayBuffer>(imageUrl, {
    responseType: "arraybuffer",
    maxContentLength: MAX_IMAGE_BYTES,
    timeout: 15_000,
    headers: { "User-Agent": "Lensistry catalog product image import" },
  });
  return Buffer.from(response.data);
}

try {
  const archiveFile = values["archive-references"];
  const archiveIds = archiveFile
    ? [...new Set(z.array(z.uuid()).parse(JSON.parse(await readFile(archiveFile, "utf8"))))]
    : [];
  const records = await db.product.findMany({
    where: { sku: { in: groceries.map(({ sku }) => sku) } },
    include: {
      images: {
        where: { id: { in: archiveIds } },
        select: { id: true, archivedAt: true },
      },
    },
  });
  if (records.flatMap(({ images }) => images).length !== archiveIds.length) {
    throw new Error("Every reference to archive must belong to one of the catalog entries.");
  }
  const recordBySku = new Map(records.map((record) => [record.sku, record]));
  const plan = groceries.flatMap((details) => {
    const record = recordBySku.get(details.sku);
    if (!record) return [];
    const source = sourceBySku.get(details.sku);
    if (!source) throw new Error(`${details.sku} has no verified image source.`);
    const currentIdentity = record.name === details.name && record.brand === details.brand;
    const legacyIdentity =
      record.name === source.previousName && record.brand === source.previousBrand;
    if (!currentIdentity && !legacyIdentity) {
      throw new Error(
        `${details.sku} has an unexpected name or brand. Review it before importing.`,
      );
    }
    const archive = record.images.filter(({ archivedAt }) => !archivedAt).map(({ id }) => id);
    const currentCover = currentIdentity ? record.catalogImageKey : null;
    if (
      currentCover &&
      record.description === details.description &&
      record.category === details.category &&
      archive.length === 0
    ) {
      return [];
    }
    if (record.indexStatus === "PROCESSING") {
      throw new Error(`${details.sku} is preparing photos. Retry after it finishes.`);
    }
    return [{ record, details, imageUrl: source.imageUrl, currentCover, archive }];
  });

  const database = new URL(config.DATABASE_URL);
  const archiveCount = plan.reduce((count, entry) => count + entry.archive.length, 0);
  console.log(`Database: ${database.host}${database.pathname}. Bucket: ${config.S3_BUCKET}.`);
  console.log(
    `${records.length} matching codes. ${plan.length} products to update. ${archiveCount} reference photos to archive.`,
  );
  if (values.apply && plan.length) {
    const prepared: Array<(typeof plan)[number] & { key: string }> = [];
    for (const entry of plan) {
      const key =
        entry.currentCover ??
        (await saveCatalogImage(
          entry.record.id,
          await imageBytes(entry.details.sku, entry.imageUrl),
        ));
      prepared.push({ ...entry, key });
    }

    const archivedAt = new Date();
    await db.$transaction(
      async (tx) => {
        for (const { record, details, key, archive } of prepared) {
          const { count } = await tx.product.updateMany({
            where: { id: record.id, updatedAt: record.updatedAt },
            data: {
              name: details.name,
              brand: details.brand,
              description: details.description,
              category: details.category,
              catalogImageKey: key,
              ...(archive.length ? { indexStatus: "PENDING", indexError: null } : {}),
            },
          });
          if (count !== 1) throw new Error(`${details.sku} changed during the import. Retry.`);
          if (archive.length) {
            const result = await tx.referenceImage.updateMany({
              where: { id: { in: archive }, productId: record.id, archivedAt: null },
              data: { archivedAt },
            });
            if (result.count !== archive.length) {
              throw new Error(`${details.sku} reference photos changed during the import. Retry.`);
            }
          }
        }
      },
      { timeout: 30_000 },
    );
    console.log(
      `Updated ${prepared.length} products and archived ${archiveCount} reference photos.`,
    );
  }
} finally {
  await db.$disconnect();
}
