import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@bomi/design-system", "@bomi/ui"],
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [
      {
        source: "/store/:slug/notifications/opt-out",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
