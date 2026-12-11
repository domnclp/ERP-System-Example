import type { Metadata } from "next";
import { IBM_Plex_Sans, Playfair_Display } from "next/font/google";
import { FieldWarnings } from "@/components/field-warnings";
import { THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// Playfair Display for headings, IBM Plex Sans for everything else (Super Admin,
// 2026-10-27). Plex Sans has tabular figures, which tables and amounts rely on.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
});
const display = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Acme Enterprises",
  description: "Internal system for Acme Enterprises.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script sets data-theme before React loads, hence
    // suppressHydrationWarning on <html> only.
    <html lang="en" className={`${plex.variable} ${display.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={THEME_COLOR.light} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <FieldWarnings />
      </body>
    </html>
  );
}
