import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
