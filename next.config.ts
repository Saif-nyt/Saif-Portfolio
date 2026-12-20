import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Pin the agent upgrade policy that resolved the security advisory.
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // Source maps crash Turbopack's emit stage on this toolchain; they are
  // not needed for the live site and only slow production builds.
  productionBrowserSourceMaps: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Uploaded SVGs (public/media) may pass through the optimizer.
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  async headers() {
    return [
      // Public project artwork is safe to keep in the browser cache. Revalidate
      // after a day so replacing an image at the same URL is eventually visible.
      {
        source: "/projects/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/environment/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      // Self-hosted 2D jungle journey art (backgrounds, foliage cut-outs).
      {
        source: "/assets/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/media/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // SVG responses are never treated as active documents.
          { key: "Content-Security-Policy", value: "sandbox; default-src 'none'" },
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
};

export default nextConfig;
