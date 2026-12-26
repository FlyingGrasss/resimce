import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import {
  openGraphImages,
  siteDescription,
  siteName,
  siteUrl,
  twitterImage,
} from "@/lib/site";
import "./globals.css";

// The canonical URL is set per page, because every page would inherit it from
// here. The icons, images and manifest are static files in public/: Next's file
// conventions in this folder would override what is declared here.
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: siteName, template: `%s | ${siteName}` },
  description: siteDescription,
  applicationName: siteName,
  manifest: "/manifest.json",
  keywords: [
    "resimce",
    "emoji",
    "resimce sözlüğü",
    "emoji anlamları",
    "Türkçe emoji adları",
    "emoji çevirisi",
    "Türk dilleri",
    "TÜBİTAK 2204-A",
  ],
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName,
    title: siteName,
    description: siteDescription,
    images: openGraphImages,
  },
  // WhatsApp shows the square image.
  other: { "og:image:secure_url": "/icon.png" },
  twitter: {
    card: "summary_large_image",
    title: siteName,
    description: siteDescription,
    images: twitterImage,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon.png", type: "image/png", sizes: "1080x1080" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180" },
      { url: "/icon-192.png", sizes: "192x192" },
    ],
  },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body className="font-sans antialiased">
        <a
          href="#icerik"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:rounded-field focus:bg-surface focus:px-3 focus:py-2"
        >
          İçeriğe geç
        </a>
        <SiteHeader />
        <main
          id="icerik"
          tabIndex={-1}
          className="mx-auto max-w-page px-4 py-10 outline-none sm:px-6 sm:py-16"
        >
          {children}
        </main>
        <footer className="border-t border-border">
          <p className="mx-auto max-w-page px-4 py-8 text-sm leading-6 text-muted sm:px-6">
            Resimce, TÜBİTAK 2204-A Lise Öğrencileri Araştırma Projeleri
            Yarışması için hazırlanmış bir öğrenci projesidir.
          </p>
        </footer>
      </body>
    </html>
  );
}
