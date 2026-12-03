import { fileTypeFromBuffer } from "file-type";
import { createAiClient, type AiRoute, type PhotoReference } from "./ai.js";
import { config } from "./config.js";
import { IMAGE_TYPES, readImage } from "./storage.js";

export function inferenceRequest() {
  const call = createAiClient(
    config.AI_SERVICE_URL,
    config.AI_SERVICE_SECRET,
    config.AI_SERVICE_PROTECTION_BYPASS,
  );

  return async <T>(route: AiRoute, image: Buffer | PhotoReference): Promise<T> => {
    if (config.AI_SERVICE_SECRET || Buffer.isBuffer(image)) return call<T>(route, image);
    const { bytes } = await readImage(image.objectKey);
    const type = await fileTypeFromBuffer(bytes);
    if (type?.mime !== image.contentType || !IMAGE_TYPES.some((mime) => mime === type?.mime)) {
      throw Object.assign(new Error("Invalid image file"), { status: 422 });
    }
    return call<T>(route, bytes);
  };
}
