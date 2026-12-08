import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres", "@electric-sql/pglite"],
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
};

export default nextConfig;
