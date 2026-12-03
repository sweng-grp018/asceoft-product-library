import axios from "axios";
import { SignJWT } from "jose";
import { z } from "zod";

export class ServerInferenceUnavailableError extends Error {
  constructor() {
    super("Photo search is unavailable. The photo search service has not been connected.");
    this.name = "ServerInferenceUnavailableError";
  }
}

export type AiRoute = "/embed" | "/detect";
export type PhotoReference = { objectKey: string; contentType: string };

export class AiInferenceError extends Error {
  readonly status = 502;
}

export function createAiClient(
  serviceUrl: string | undefined,
  secret?: string,
  protectionBypass?: string,
) {
  if (!serviceUrl) throw new ServerInferenceUnavailableError();
  const base = new URL(serviceUrl);
  if (
    secret &&
    base.protocol !== "https:" &&
    !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
  ) {
    throw new Error("ONNX inference requires an HTTPS endpoint");
  }

  return async function aiRequest<T>(route: AiRoute, image: Buffer | PhotoReference): Promise<T> {
    if (Buffer.isBuffer(image) === Boolean(secret)) {
      throw new Error("The configured inference service does not accept this image source");
    }
    try {
      let data: { imageBase64: string } | PhotoReference;
      let headers: Record<string, string> | undefined;
      if (Buffer.isBuffer(image)) {
        data = { imageBase64: image.toString("base64") };
      } else {
        data = { objectKey: image.objectKey, contentType: image.contentType };
        const token = await new SignJWT({ route, contentType: image.contentType })
          .setProtectedHeader({ alg: "HS256" })
          .setIssuer("lensistry-api")
          .setAudience("lensistry-onnx")
          .setSubject(image.objectKey)
          .setIssuedAt()
          .setExpirationTime("60s")
          .sign(new TextEncoder().encode(secret));
        headers = {
          Authorization: `Bearer ${token}`,
          ...(protectionBypass ? { "x-vercel-protection-bypass": protectionBypass } : {}),
        };
      }
      const response = await axios.post<T>(new URL(route, base).toString(), data, {
        headers,
        maxRedirects: 0,
        maxContentLength: 2 * 1024 * 1024,
        signal: AbortSignal.timeout(120_000),
        responseType: "json",
        transitional: { silentJSONParsing: false },
      });
      return response.data;
    } catch (error) {
      if (secret && axios.isAxiosError(error)) {
        const status = error.response?.status;
        if (status === 404 || status === 422 || status === 429) {
          const message = {
            404: "Photo object not found",
            422: "Invalid image file",
            429: "Photo search is busy. Please try again.",
          };
          throw Object.assign(new Error(message[status]), { status });
        }
      }
      throw new AiInferenceError("AI inference unavailable");
    }
  };
}

export const EMBEDDING_MODEL = "openclip-ViT-B-32-openai";
export const MATCH_THRESHOLD = 0.78;
const embedding = z
  .array(z.number().min(-1.001).max(1.001))
  .length(512)
  .refine((values) => values.some((value) => Math.abs(value) > 1e-10));

export const embeddingResult = z.object({
  embedding,
  model: z.literal(EMBEDDING_MODEL),
});
export const detectionResult = z.object({
  width: z.int().positive(),
  height: z.int().positive(),
  detectorModel: z.string(),
  detections: z
    .array(
      z.object({
        boundingBox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
        detectorScore: z.number().min(0).max(1),
        embedding,
      }),
    )
    .max(100),
});
