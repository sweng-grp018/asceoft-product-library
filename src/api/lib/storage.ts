import { createHash, randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { fileTypeFromBuffer } from "file-type";
import { config } from "./config.js";

const s3 = new S3Client({
  endpoint: config.S3_ENDPOINT,
  region: config.S3_REGION,
  forcePathStyle: true,
  // Presign before the browser has sent the body, so no payload checksum is available.
  requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: {
    accessKeyId: config.S3_ACCESS_KEY_ID,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY,
  },
});
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function newImageKey(prefix: "reference" | "shelf", ownerId?: string) {
  return `${prefix}/${ownerId ? `${ownerId}/` : ""}${randomUUID()}`;
}

export async function saveCatalogImage(productId: string, bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error("Catalog image must be 1 byte to 10 MiB.");
  }
  const detected = await fileTypeFromBuffer(bytes);
  const contentType = IMAGE_TYPES.find((type) => type === detected?.mime);
  if (!contentType) throw new Error("Catalog image must be a JPEG, PNG, or WebP.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const key = `catalog/${productId}/${hash}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
  );
  return key;
}

export async function viewUrl(key: string) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }), {
    expiresIn: 300,
  });
}

export async function deleteImage(key: string, abortSignal?: AbortSignal) {
  await s3.send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }), { abortSignal });
}

export async function uploadUrl(key: string, contentType: string, contentLength?: number) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
      IfNoneMatch: contentLength === undefined ? undefined : "*",
    }),
    {
      expiresIn: 300,
      signableHeaders:
        contentLength === undefined
          ? undefined
          : new Set(["content-length", "content-type", "if-none-match"]),
    },
  );
}

export async function stageSearchImage(key: string, bytes: Buffer, contentType: string) {
  await s3.send(
    new PutObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
    { abortSignal: AbortSignal.timeout(10_000) },
  );
}

export async function readImage(key: string) {
  const head = await s3.send(new HeadObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
  if (!head.ContentLength || head.ContentLength > MAX_IMAGE_BYTES) {
    throw Object.assign(new Error("Image must be 1 byte to 10 MiB"), { status: 422 });
  }
  const response = await s3.send(new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
  return {
    bytes: Buffer.from(await response.Body!.transformToByteArray()),
    contentType: head.ContentType,
  };
}
