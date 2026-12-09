import type { NextConfig } from "next";
// Sentry 11 moved the build-time wrapper to the /config subpath.
import { withSentryConfig } from "@sentry/nextjs/config";
import { buildContentSecurityPolicy } from "./src/lib/csp";

/**
 * Module shim for next-intl's dev plugin (loaded because its `require` export
 * always resolves to the development CJS build). That build top-level-requires
 * `@swc/core` and `@parcel/watcher` (message extraction / watch mode), which
 * pull their own native addons and fail inside Next's config loader
 * ("Failed to load native binding"). Map them onto Next's bundled SWC and a
 * no-op watcher — neither is used during a production build.
 *
 * NOTE: the shim must be installed BEFORE next-intl/plugin is required, so the
 * plugin is loaded with a lazy require below (a static import would hoist
 * above this block in the transpiled output).
 */
const NodeModule = require("module") as typeof import("module") & {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const shims: Record<string, unknown> = {
  "@swc/core": require("next/dist/build/swc"),
  "@parcel/watcher": {
    subscribe: async () => ({ unsubscribe: async () => undefined }),
    getEventsSince: async () => [],
    writeSnapshot: async () => undefined,
  },
};
const originalLoad = NodeModule._load;
NodeModule._load = function (request: string, parent: unknown, isMain: boolean) {
  if (Object.prototype.hasOwnProperty.call(shims, request)) return shims[request];
  return originalLoad.call(this, request, parent, isMain);
};

const createNextIntlPlugin = (require("next-intl/plugin") as
  | { default: (configPath: string) => (config: NextConfig) => NextConfig }
  | ((configPath: string) => (config: NextConfig) => NextConfig)) as
  | ((configPath: string) => (config: NextConfig) => NextConfig);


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
  {
    // Same policy for Vercel and standalone/Caddy deployments. Kept in the
    // app (not vercel.json) so self-hosted targets cannot silently lose it.
    key: "Content-Security-Policy",
    value: buildContentSecurityPolicy({
      dev: process.env.NODE_ENV !== "production",
      postHogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    }),
  },
];

const withNextIntl = createNextIntlPlugin('./src/i18n/config.ts');

const nextConfig: NextConfig = {
  output: "standalone",
  /* web-push is a Node-only CommonJS package (and pulls Node built-ins). Keep
     it out of every bundle so Turbopack does not statically analyze its
     exports; Node route handlers and the job queue require it at runtime. */
  serverExternalPackages: ["web-push"],
  /* D6: never advertise the framework; gzip/brotli compression for responses
     that are not already compressed upstream (audio/PDF pass through as-is) */
  poweredByHeader: false,
  compress: true,
  /* config options here */
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1:3000", "localhost:3000", "*.space-z.ai", "*.chatglm.cn"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      // Large static assets are content-stable and currently ship with the app.
      // Long-lived caching avoids re-downloading multi-MB PDFs/audio on every
      // visit; the ZIP and service worker stay revalidated.
      {
        source: "/books/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/audio/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/galaxy/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/screenshots/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/pdf.worker.min.mjs",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
      {
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@radix-ui/react-icons",
      "framer-motion",
      "recharts",
    ],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "*.vercel-storage.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
    ],
  },
};

const sentryWebpackPluginOptions = {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.SENTRY_AUTH_TOKEN,
  hideSourceMaps: true,
  disableLogger: true,
  automaticVercelMonitors: true,
};

export default withSentryConfig(withNextIntl(nextConfig), sentryWebpackPluginOptions);
