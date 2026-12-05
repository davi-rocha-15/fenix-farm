import type { MetadataRoute } from "next";

export const BRAND = {
  background: "#15100c",
  gold: "#e9b44c",
} as const;

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fenix 3D — Farm",
    short_name: "Fenix Farm",
    description: "Gestão da farm de impressão 3D da Fenix 3D",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: BRAND.background,
    theme_color: BRAND.background,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
