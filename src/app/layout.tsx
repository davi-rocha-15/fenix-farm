import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { cn } from "@/lib/utils";
import "./globals.css";

// One family; the width axis does the work (expanded for the wordmark).
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Fenix 3D — Farm",
  description: "Gestão da farm de impressão 3D da Fenix 3D",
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
