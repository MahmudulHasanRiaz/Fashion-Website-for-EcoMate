import type { NextConfig } from "next";

/**
 * Deployment target: shared hosting / VPS running Node directly.
 * `output: "standalone"` produces .next/standalone/server.js with only the
 * dependencies actually used — copy that folder plus `public/` and
 * `.next/static/` to the host and run `node server.js`.
 * (Cloudflare vinext comes last, after shared-hosting proof — see
 * docs/cloudflare-vinext.md. No Vercel.)
 */

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-site" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Next.js inline bootstrap + tracking pixels (Meta/TikTok/GA4)
      "script-src 'self' 'unsafe-inline' https://connect.facebook.net https://analytics.tiktok.com https://www.googletagmanager.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://www.facebook.com https://analytics.tiktok.com https://www.google-analytics.com https://region1.google-analytics.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Build uses webpack (see package.json): shared hosting (Hostinger) blocks
  // Turbopack's loopback loader connection, and workerThreads is disabled on
  // Node 24. Webpack build needs neither.
  output: "standalone",
  // Auto-migration reads these at runtime; make sure the standalone output
  // carries them (shared hosting has no terminal for db:migrate:prod).
  outputFileTracingIncludes: {
    "/api/setup": ["./src/server/db/migrations/**/*", "./public/demo/**/*"],
    "/setup": ["./src/server/db/migrations/**/*"],
    "/": ["./src/server/db/migrations/**/*"],
    // Demo placeholder images must ship inside the standalone output so the
    // one-click "Add demo data" never points at missing files.
    "/admin": ["./public/demo/**/*"],
    "/admin/products": ["./public/demo/**/*"],
  },
  poweredByHeader: false,
  // Local-upload resizing only (see src/lib/image.ts): no remotePatterns,
  // so the optimizer never fetches arbitrary external URLs. WebP only —
  // AVIF encoding is too CPU-heavy for shared hosting.
  images: { formats: ["image/webp"], deviceSizes: [320, 480, 640, 828, 1080, 1280] },
  compress: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Private surfaces never cache (audit m3): admin, account, order
        // tracking, checkout, setup and all API responses.
        source: "/(admin|account|checkout|order|orders|setup|api)/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        // Hashed build assets: immutable, cache forever.
        source: "/_next/static/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // Uploaded media (local storage): long cache; filenames are unique.
        source: "/uploads/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000, immutable" },
          // Uploaded files must never execute as documents in our origin.
          { key: "Content-Security-Policy", value: "sandbox" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
