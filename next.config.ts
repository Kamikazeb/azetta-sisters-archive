import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Catalog photography is pre-encoded by the importer (public/media); no runtime optimization needed.
  images: { unoptimized: true },
  trailingSlash: false,
  // ~4,000 statically generated pages read the same catalog files; keep workers modest.
  experimental: { cpus: 2 },
  async headers() {
    return [{ source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
