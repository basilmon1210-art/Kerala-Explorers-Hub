import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/**
 * CSP ships as Report-Only on purpose: it cannot break sign-in or maps while you
 * verify it in the browser console on the real domain. Once clean, rename the
 * header key to `Content-Security-Policy` (see docs/DEPLOYMENT.md).
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://*.supabase.co wss://*.supabase.co",
  "frame-src https://www.openstreetmap.org https://*.firebaseapp.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-KEH-Release", value: process.env.WORKERS_CI_COMMIT_SHA?.match(/^[a-f0-9]{40}$/)?.[0] || "events-20261219" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  // Needed so the Google sign-in popup can talk back to the opener.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(isProd
    ? [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "Content-Security-Policy-Report-Only", value: csp },
      ]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // No Next.js development badge/overlay indicator at the bottom of the page.
  devIndicators: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
      // Drive-hosted images (profile / story / site media): thumbnail endpoint redirects to lh3.
      { protocol: "https", hostname: "drive.google.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // Supabase Storage (public buckets: avatars, site-images)
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      // Category / destination images committed to GitHub (see docs/DEPLOYMENT.md)
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Lets `next dev` use Cloudflare bindings (R2/D1/…) when you opt in.
if (process.env.NODE_ENV === "development" && process.env.CF_DEV_BINDINGS === "1") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
