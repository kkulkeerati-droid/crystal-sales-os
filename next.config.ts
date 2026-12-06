import type { NextConfig } from "next";

const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = isStaticExport
  ? {
      output: "export",
      basePath: "/ai-sales-copilot",
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {};

export default nextConfig;
