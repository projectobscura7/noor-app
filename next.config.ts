import type { NextConfig } from "next";

/**
 * Security headers (Phase A8, docs/BACKEND-AUDIT.md §6 finding #8).
 * Applied to every response regardless of deployment target (Vercel adds the
 * same via vercel.json; this covers standalone/Bun/self-hosted runs).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
  },
  {
    // Only sent meaningfully over HTTPS; harmless on localhost
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  /* D6: never advertise the framework; gzip/brotli compression for responses
     that are not already compressed upstream (audio/PDF pass through as-is) */
  poweredByHeader: false,
  compress: true,
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  allowedDevOrigins: ["*.space-z.ai", "*.chatglm.cn"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
