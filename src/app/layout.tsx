import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { siteDescription, siteName, siteUrl, socialImage } from "@/lib/site";
import "./globals.css";

// The canonical URL is set per page, because every page would inherit it from
// here. The icon and manifest links come from the files in this folder.
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: siteName, template: `%s | ${siteName}` },
  description: siteDescription,
  applicationName: siteName,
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
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: siteName,
    description: siteDescription,
    images: [socialImage],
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
          className="mx-auto max-w-page px-4 py-16 outline-none sm:px-6 sm:py-24"
        >
          {children}
        </main>
      </body>
    </html>
  );
}
