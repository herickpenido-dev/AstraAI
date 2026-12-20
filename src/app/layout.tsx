import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "@/components/service-worker";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });

// App privado: toda página depende da sessão do usuário — nada é pré-renderizado.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "AstraAI", template: "%s · AstraAI" },
  description: "Assistente executiva pessoal.",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  // Tela inicial do iPhone/iPad e Dock do Mac (Safari → Compartilhar → Adicionar).
  appleWebApp: { capable: true, title: "Astra", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#080D19",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={manrope.variable}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
