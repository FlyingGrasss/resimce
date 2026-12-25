import {
  absoluteUrl,
  pageMetadata,
  serializeJsonLd,
  siteDescription,
  siteName,
  siteTagline,
} from "@/lib/site";

export const metadata = pageMetadata({
  title: siteTagline,
  description: siteDescription,
  path: "/",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  url: absoluteUrl("/"),
  inLanguage: "tr",
};

export default function HomePage() {
  return (
    <div className="max-w-reading">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
        Resimce (emoji) içeren cümleleri düz Türkçeye çevirmek
      </h1>
      <p className="mt-6 text-lg leading-8">
        Bu TÜBİTAK 2204-A lise projesi, bir cümledeki resimcelerin ne
        anlattığını bulup aynı cümleyi resimcesiz Türkçeyle yazmayı
        amaçlamaktadır. Proje geliştirme aşamasındadır.
      </p>

      <section
        aria-labelledby="resimce-nedir"
        className="mt-16 border-t border-border pt-8"
      >
        <h2 id="resimce-nedir" className="text-2xl font-bold">
          Resimce ne demek?
        </h2>
        <p className="mt-4 leading-7">
          Türk Dil Kurumunun Güncel Türkçe Sözlük’üne göre resimce, genellikle
          sanal yazışmalarda sözcüklerin yerine kullanılan simgelerin her
          biridir. Bu simgeler yüz ve el ifadeleri ile taşıt, bina, yiyecek gibi
          görsellerden oluşur. Sözlük, eş anlamlısı olarak emoji sözcüğünü
          verir.
        </p>
        <p className="mt-4">
          <a
            href="https://sozluk.gov.tr/"
            className="underline underline-offset-4 hover:text-muted"
          >
            TDK Sözlükleri
          </a>
        </p>
      </section>
    </div>
  );
}
