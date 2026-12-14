import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: { agentUpgrade: "security" },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The PDFs embed Noto Sans and Noto Serif from src/lib/pdf/fonts (lib/pdf/documents.tsx);
  // the BIR 2316 is written onto BIR's own PDF in src/lib/pdf/forms (lib/pdf/bir-2316.ts).
  outputFileTracingIncludes: {
    "/payroll/**": ["./src/lib/pdf/fonts/*.ttf", "./src/lib/pdf/forms/*.pdf"],
    "/inventory/export/**": ["./src/lib/pdf/fonts/*.ttf"],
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
  // Internal system: keep every route out of search engines, and out of other sites' frames.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
