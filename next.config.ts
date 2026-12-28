import type { NextConfig } from "next";

// `npm run build:android` sets this: the app ships inside the APK as plain static files.
const nativeApp = process.env.ABOT_TARGET === "android";

// NEXT_PUBLIC_ variables are copied into the app for everyone to read. A private licence key put
// there by mistake ("d" is the private part of a JWK) must stop the build, not ship.
if (/"d"\s*:/.test(process.env.NEXT_PUBLIC_ABOT_LICENSE_PUBLIC_KEY ?? "")) {
  throw new Error("NEXT_PUBLIC_ABOT_LICENSE_PUBLIC_KEY holds a private key. Put only the public key there (scripts/make-license-keys.mjs).");
}

/**
 * Content-Security-Policy for the web build (security audit 2026-11-11). Scripts come from this
 * site only; 'unsafe-inline' stays because Next.js writes its page data as inline scripts and a
 * static page has no per-request nonce. The policy still blocks scripts from other hosts, plugins,
 * <base> tricks, forms posting elsewhere, and data sent to hosts ABOT does not use.
 */
function contentSecurityPolicy(): string {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    "script-src-attr 'none'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    // Exercise photos, Google profile pictures and lifters' own GIF links come from many hosts.
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    `connect-src 'self' ${supabase} ${supabase.replace(/^https:/, "wss:")} https://api.github.com https://raw.githubusercontent.com https://nominatim.openstreetmap.org https://overpass-api.de https://www.tiktok.com${dev ? " ws:" : ""}`.replace(/ +/g, " "),
    "frame-src https://www.youtube-nocookie.com https://www.tiktok.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Vercel Web Analytics runs on the web build only: the APK has no /_vercel/insights to call.
  // ABOT_NATIVE_APP: Mission Control (/admin) is left out of the APK (owner, 2026-11-16).
  env: { ABOT_WEB_ANALYTICS: nativeApp ? "0" : "1", ABOT_NATIVE_APP: nativeApp ? "1" : "0" },
  ...(nativeApp ? { output: "export" as const, trailingSlash: true } : {}),
  // Partial prerendering needs a server; the static export goes without it.
  cacheComponents: !nativeApp,
  // The dev badge sits over the Home tab of the bottom bar; errors still surface without it.
  devIndicators: false,
  partialPrefetching: !nativeApp,
  // Web build only (a static export has no server to send headers). No page is meant to be shown
  // inside another site's frame; that includes /admin, which would otherwise be open to clickjacking.
  ...(nativeApp
    ? {}
    : {
        async headers() {
          return [
            // Only bundled public artwork. URLs are stable across releases, so revalidate daily.
            ...["illustrations", "thumbs", "food"].map(folder => ({
              source: `/${folder}/:path*`,
              headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
            })),
            {
              source: "/:path*",
              headers: [
                { key: "Content-Security-Policy", value: contentSecurityPolicy() },
                { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()" },
                { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
              ],
            },
            {
              source: "/vision/pose-worker.js",
              headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" }],
            },
          ];
        },
      }),
  turbopack: {
    // Android: Vercel Web Analytics is web only, so the APK gets an empty stand-in.
    ...(nativeApp ? { resolveAlias: { "@vercel/analytics/next": "./src/lib/no-analytics.tsx" } } : {}),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
