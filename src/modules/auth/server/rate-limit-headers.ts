import "server-only";

export function authRateLimitHeaders(headers: Headers): Record<string, string> {
  if (
    process.env.VERCEL !== "1" ||
    process.env.VERCEL_ENV === "development" ||
    !process.env.API_INTERNAL_URL
  ) {
    return {};
  }
  const clientIp = headers.get("x-vercel-forwarded-for");
  return clientIp ? { "x-lensistry-client-ip": clientIp } : {};
}
