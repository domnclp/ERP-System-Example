import type { NextConfig } from "next";

// A fixed policy: a nonce needs every page rendered per request, which cacheComponents rules out,
// and Next streams inline scripts, so scripts keep 'unsafe-inline'. Development also needs 'unsafe-eval'.
// Google Maps hosts follow Google's allowlist policy for the Maps JavaScript API.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://maps.googleapis.com${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com",
  "font-src 'self' https://fonts.gstatic.com",
  `connect-src 'self' ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""} https://*.googleapis.com https://*.gstatic.com`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: { agentUpgrade: "security" },
  partialPrefetching: true,
  // The dev server prints every Server Action call with its arguments. signInWithPassword,
  // savePassword and checkCode take passwords and codes (ACC-2), so that log stays off.
  logging: { serverFunctions: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The PDFs embed Noto Sans and Noto Serif from src/lib/pdf/fonts (lib/pdf/documents.tsx);
  // the official forms are written onto the agencies' and BIR's own PDFs in src/lib/pdf/forms (lib/pdf/form-filler.ts).
  outputFileTracingIncludes: {
    "/payroll/**": ["./src/lib/pdf/fonts/*.ttf", "./src/lib/pdf/forms/*.pdf"],
    "/inventory/export/**": ["./src/lib/pdf/fonts/*.ttf"],
    "/attendance/**": ["./src/lib/pdf/fonts/*.ttf"],
    "/employees/**": ["./src/lib/pdf/fonts/*.ttf", "./src/lib/pdf/logo.png"],
  },
  // Exports became All downloads, then joined Reports; old bookmarks still land there.
  async redirects() {
    return [
      { source: "/payroll/exports", destination: "/payroll/reports", permanent: true },
      { source: "/payroll/downloads", destination: "/payroll/reports", permanent: true },
      // Suppliers became a tab of Receipts (INV-5); a supplier's page is Receipts filtered to it.
      { source: "/inventory/suppliers", destination: "/inventory/receipts?tab=suppliers", permanent: true },
      { source: "/inventory/suppliers/:id", destination: "/inventory/receipts?supplier=:id", permanent: true },
      // The four year-end pages became tabs of Year-end reports; ?year= carries over.
      { source: "/payroll/reports/thirteenth-month", destination: "/payroll/reports/year-end?report=13th-month", permanent: true },
      { source: "/payroll/reports/certificates", destination: "/payroll/reports/year-end?report=bir-2316", permanent: true },
      { source: "/payroll/reports/alphalist", destination: "/payroll/reports/year-end?report=alphalist", permanent: true },
      { source: "/payroll/reports/annex-f", destination: "/payroll/reports/year-end?report=annex-f", permanent: true },
    ];
  },
  poweredByHeader: false,
  // Internal system: keep every route out of search engines, and out of other sites' frames.
  // The security headers follow OWASP (documentation/architecture/conventions.md › Security headers).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          // Report-only until FIRST-PAYROLL.md step 3 enforces it. No report endpoint: watch the browser console.
          { key: "Content-Security-Policy-Report-Only", value: CSP },
        ],
      },
    ];
  },
};

export default nextConfig;
