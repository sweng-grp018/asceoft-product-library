import { isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator } from "express-rate-limit";

export function authRateLimitKey(
  req: Pick<Request, "headers" | "ip">,
  useVercelClientIp = process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development",
): string {
  // On Vercel only the public Next.js service can reach this API through its private binding.
  const clientIp = useVercelClientIp ? req.headers["x-lensistry-client-ip"] : undefined;
  const ip = typeof clientIp === "string" && isIP(clientIp) ? clientIp : req.ip;
  return ip ? ipKeyGenerator(ip) : "unknown";
}

export const authRateLimitOptions = {
  keyGenerator: (req: Request) => authRateLimitKey(req),
  standardHeaders: "draft-8",
  legacyHeaders: false,
} as const;
