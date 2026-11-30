import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource-variable/inter";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "./globals.css";
import "./landing.css";

export const metadata: Metadata = {
  title: "Zaro · Don’t type your khata. Just speak it.",
  description: "Voice-first udhaar ledger for Indian shopkeepers. Itemised, confidence-gated, audited.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  icons: { icon: [{ url: "/brand/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.ico", sizes: "any" }], apple: "/apple-touch-icon.png" },
  openGraph: { title: "Zaro · Don’t type your khata. Just speak it.", description: "Voice-first udhaar ledger for Indian shopkeepers. Itemised, confidence-gated, audited.", images: [{ url: "/og-image.png", width: 1200, height: 630 }], type: "website" },
  twitter: { card: "summary_large_image", images: ["/og-image.png"] },
};
export const viewport: Viewport = { themeColor: "#111827", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
