import type { Metadata, Viewport } from "next";
import { OfflineReady } from "@/components/OfflineReady";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: { default: "File360 — resolva seu arquivo", template: "%s · File360" },
  description: "Converta imagens, organize PDFs, corte mídia e compacte arquivos diretamente no navegador.",
  applicationName: "File360",
  robots: process.env.NEXT_PUBLIC_PRODUCTION === "true" ? "index, follow" : "noindex, nofollow",
  icons: { apple: `${base}/icon-192.png` },
  appleWebApp: { capable: true, title: "File360" },
};

export const viewport: Viewport = { themeColor: "#f4f1e9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}<OfflineReady /></body>
    </html>
  );
}
