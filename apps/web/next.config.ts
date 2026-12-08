import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@bomi/design-system", "@bomi/ui"],
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
