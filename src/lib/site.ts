import type { Metadata } from "next";

/** The public address. Change it here if the site moves to another domain. */
export const siteUrl = "https://resimce.balogrenci.org";
export const siteName = "Resimce";
export const siteTagline =
  "Resimce (emoji) içeren cümleleri düz Türkçeye çevirmek";
export const siteDescription =
  "Resimce (emoji) içeren Türkçe cümleleri resimcesiz, düz Türkçeye çevirmeyi amaçlayan lise araştırma projesi.";

// Static files in public/, rendered by scripts/site/images.mts.
const imageAlt = `${siteName}: ${siteTagline}`;
export const openGraphImages = [
  {
    url: "/icon.png",
    width: 1080,
    height: 1080,
    alt: `${siteName} simgesi`,
    type: "image/png",
  },
  { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: imageAlt },
];
export const twitterImage = {
  url: "/twitter-image.jpg",
  width: 1200,
  height: 675,
  alt: imageAlt,
};

export function absoluteUrl(path: string) {
  return new URL(path, siteUrl).toString();
}

/**
 * Metadata for one page. Next replaces `openGraph` and `twitter` as a whole
 * instead of merging them with the layout, so both are always complete here.
 */
export function pageMetadata({
  title,
  description,
  path,
  noIndex = false,
}: {
  /** Without the site name, which is added here. */
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
}): Metadata {
  const fullTitle = `${title} | ${siteName}`;

  return {
    // Absolute, because the layout's template does not reach the home page.
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "tr_TR",
      siteName,
      url: path,
      title: fullTitle,
      description,
      images: openGraphImages,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: twitterImage,
    },
    ...(noIndex && { robots: { index: false, follow: true } }),
  };
}

/** Serialises JSON-LD so that no value can close the script element. */
export function serializeJsonLd(data: Record<string, unknown>) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
