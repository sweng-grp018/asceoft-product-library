import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the development badge from covering controls in CI browser tests.
  devIndicators: process.env.CI ? false : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  redirects() {
    return [
      { source: "/dashboard", destination: "/overview", permanent: false },
      { source: "/training", destination: "/repository?tab=products", permanent: false },
      { source: "/detection", destination: "/repository?tab=search", permanent: false },
      { source: "/history", destination: "/repository?tab=search", permanent: false },
    ];
  },
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
};

export default nextConfig;
