import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  images: {
    formats: ["image/avif", "image/webp"],
    // The source photos are 1600×900; do not generate upscaled 2048/3840 crops.
    deviceSizes: [640, 750, 828, 1080, 1200, 1600],
    imageSizes: [256, 384],
    qualities: [75, 82],
  },
  async redirects() {
    return [
      {
        // The address before the domain; one site must have one address in Google.
        source: "/:path*",
        has: [{ type: "host", value: "i80things.vercel.app" }],
        destination: "https://www.i80things.com/:path*",
        permanent: true,
      },
      {
        source: "/data",
        destination: "/exits",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            // Location is for "Use my location" on our own pages; embedded frames (ads) still get none.
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
