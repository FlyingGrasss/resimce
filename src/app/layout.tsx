import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Resimce", template: "%s | Resimce" },
  description:
    "Resimce (emoji) içeren Türkçe cümleleri resimcesiz, düz Türkçeye çevirmeyi amaçlayan lise araştırma projesi.",
};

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
