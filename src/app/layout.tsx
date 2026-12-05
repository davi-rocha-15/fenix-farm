import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { cn } from "@/lib/utils";
import { BRAND } from "./manifest";
import "./globals.css";

// One family; the width axis does the work (expanded for the wordmark).
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Fenix 3D — Farm",
  description: "Gestão da farm de impressão 3D da Fenix 3D",
  applicationName: "Fenix Farm",
  appleWebApp: {
    capable: true,
    title: "Fenix Farm",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: BRAND.background,
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={cn("font-sans", archivo.variable)}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
