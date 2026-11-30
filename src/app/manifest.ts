import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Zaro: voice khata",
    short_name: "Zaro",
    description: "Speak your udhaar. Itemised, confidence-gated, audited.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF9",
    theme_color: "#111827",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
