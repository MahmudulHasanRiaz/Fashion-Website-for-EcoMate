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
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Shared hosting (Hostinger) blocks loopback TCP between Turbopack and its
    // loader child processes; worker threads avoid that connection entirely.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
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
