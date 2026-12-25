import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

const paths = ["/", "/ceviri", "/sozluk", "/yontem", "/kaynakca"];

// No lastModified: the site keeps no real modification dates.
export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
