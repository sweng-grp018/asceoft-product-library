import { randomInt } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { config } from "../../lib/config.js";
import { Prisma } from "../../generated/prisma/client.js";

const secret = new TextEncoder().encode(config.JWT_SECRET);
const audience = `${config.JWT_AUDIENCE}:product-code-preview`;

export const productCodeAttempts = 20;

export function generateProductCode() {
  return `PH-GR-${String(randomInt(100_000)).padStart(5, "0")}`;
}

export async function signProductCode(code: string, userId: string) {
  return new SignJWT({ sku: code })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(config.JWT_ISSUER)
    .setAudience(audience)
    .setSubject(userId)
    .setExpirationTime("1h")
    .sign(secret);
}

export async function verifyProductCode(token: string, userId: string) {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    issuer: config.JWT_ISSUER,
    audience,
    subject: userId,
    requiredClaims: ["exp", "sku"],
  });
  if (typeof payload.sku !== "string" || !/^PH-GR-\d{5}$/.test(payload.sku)) {
    throw new Error("Invalid product code preview");
  }
  return payload.sku;
}

export function isProductCodeConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
    return false;
  const adapterError = error.meta?.driverAdapterError as
    | { cause?: { constraint?: { fields?: string[]; index?: string } } }
    | undefined;
  const constraint = adapterError?.cause?.constraint;
  const target = error.meta?.target ?? constraint?.fields ?? constraint?.index;
  return Array.isArray(target) ? target.includes("sku") : target === "Product_sku_key";
}
