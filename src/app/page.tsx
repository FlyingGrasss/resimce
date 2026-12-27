import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import { Translator } from "@/components/ceviri/translator";
import { MeaningBubble } from "@/components/meaning-bubble";
import manifest from "@/generated/emoji-manifest.json";
import type { EmojiEntry } from "@/lib/contracts";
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

/** Written by us to explain the problem; these are not model output. */
const pairs = [
  {
    glyph: "🙏",
    first: { text: "Notları bana da atar mısın", meaning: "rica ederek" },
    second: { text: "Yardımın için sağ ol", meaning: "teşekkür ederek" },
  },
  {
    glyph: "👏",
    first: { text: "Birinci olmuşsun, helal", meaning: "kutlayarak" },
    second: { text: "Yine geç kaldın, bravo", meaning: "alay ederek" },
  },
];

const picks = ["😭", "🙏", "👏", "🙃", "😂", "🔥", "👍", "🥲"];

const linkClass = "font-medium underline underline-offset-4 hover:text-muted";

/** Runs at build time: the page is static. */
async function loadPicks() {
  const json = await readFile(
    join(process.cwd(), "src/generated/emoji.json"),
    "utf8",
  );
  const byGlyph = new Map(
    (JSON.parse(json) as EmojiEntry[]).map((entry) => [entry.glyph, entry]),
  );
  return picks.flatMap((glyph) => byGlyph.get(glyph) ?? []);
}

export default async function HomePage() {
  const entries = await loadPicks();
  const emojiCount = manifest.counts.fullyQualified.toLocaleString("tr");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <div className="grid items-end gap-8 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <div>
          <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl sm:leading-tight">
            Bu 😭 gülüyor&nbsp;mu, ağlıyor&nbsp;mu?
          </h1>
          <p className="mt-4 max-w-reading text-lg leading-8">
            Resimcenin (emojinin) anlamı cümleye göre değişir. Mesajınızı
            yazın, resimcelerin ne anlattığını düz Türkçeyle okuyun.
          </p>
        </div>
        <div className="space-y-3">
          <MeaningBubble
            text="Seni çok özledim"
            glyph="😭"
            meaning="üzülerek"
            revealAfterMs={1400}
          />
          <MeaningBubble
            text="Gülmekten öldüm"
            glyph="😭"
            meaning="gülerek"
            side="right"
            revealAfterMs={2400}
          />
        </div>
      </div>

      <section aria-label="Çeviri" className="mt-10">
        <Translator />
      </section>

      <section aria-labelledby="ayni-resimce" className="mt-20">
        <h2 id="ayni-resimce" className="text-2xl font-bold sm:text-3xl">
          Aynı resimce, farklı anlam
        </h2>
        <p className="mt-3 max-w-reading leading-7">
          Anlamını görmek için balonlara dokunun. Balonlardaki örnekleri
          konuyu anlatmak için biz yazdık, modelin çıktısı değildir.
        </p>
        <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
          {pairs.map(({ glyph, first, second }) => (
            <div key={glyph} className="space-y-3">
              <MeaningBubble {...first} glyph={glyph} />
              <MeaningBubble {...second} glyph={glyph} side="right" />
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="sozluk" className="mt-20">
        <h2 id="sozluk" className="text-2xl font-bold sm:text-3xl">
          Türkçe Resimce Sözlüğü
        </h2>
        <p className="mt-3 max-w-reading leading-7">
          {emojiCount} resimceyi Türkçe adıyla, anahtar sözcüğüyle veya diğer Türk
          dillerindeki adıyla arayın.
        </p>
        <form
          action="/sozluk"
          className="mt-6 flex max-w-reading items-end gap-2"
        >
          <div className="min-w-0 flex-1">
            <label htmlFor="sozluk-arama" className="text-sm font-medium">
              Ad, anahtar sözcük veya resimce
            </label>
            <input
              id="sozluk-arama"
              name="ara"
              type="search"
              autoComplete="off"
              placeholder="Örneğin: gülen yüz"
              className="mt-2 h-11 w-full rounded-field border border-border-strong bg-surface px-3 text-base"
            />
          </div>
          <button
            type="submit"
            className="h-11 rounded-field border border-border-strong px-5 font-medium hover:bg-subtle"
          >
            Ara
          </button>
        </form>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {entries.map((entry) => (
            <li key={entry.id}>
              <a
                href={`/sozluk?ara=${encodeURIComponent(entry.glyph)}`}
                className="flex h-full flex-col gap-2 rounded-container border border-border p-4 hover:border-border-strong hover:bg-accent-soft"
              >
                <span aria-hidden="true" className="text-4xl leading-none">
                  {entry.glyph}
                </span>
                <span className="leading-6">{entry.trName}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5">
          <Link href="/sozluk" className={linkClass}>
            Sözlüğün tamamı
          </Link>
        </p>
      </section>

      <section aria-labelledby="proje" className="mt-20">
        <h2 id="proje" className="text-2xl font-bold sm:text-3xl">
          Projede ne bulduk?
        </h2>
        <dl className="mt-6 grid gap-8 md:grid-cols-3">
          <div className="flex flex-col-reverse justify-end gap-2">
            <dt className="leading-7">
              604 kişilik anketimizde, resimceyle oluşturulan bir öykünün yazılı
              bir öykü kadar duygu ve düşünce aktaramayacağını düşünenlerin
              oranı
            </dt>
            <dd className="text-4xl font-bold">%83,6</dd>
          </div>
          <div className="flex flex-col-reverse justify-end gap-2">
            <dt className="leading-7">
              Resimcenin yazıyla ifade becerisini azaltabileceğini düşünen
              yetişkinlerin oranı. Öğrencilerde bu oran %33,8’dir.
            </dt>
            <dd className="text-4xl font-bold">%58,5</dd>
          </div>
          <div className="flex flex-col-reverse justify-end gap-2">
            <dt className="leading-7">
              Büyük modelimizin, daha önce görmediği 879 örnekte yapay zekâ
              etiketleriyle uyumu. Bu, doğruluk oranı değildir.
            </dt>
            <dd className="text-4xl font-bold">%92,0</dd>
          </div>
        </dl>
        <p className="mt-6">
          <Link href="/yontem" className={linkClass}>
            Yöntemimiz ve sonuçlarımız
          </Link>
        </p>
      </section>

      <section
        aria-labelledby="resimce-nedir"
        className="mt-20 max-w-reading border-t border-border pt-10"
      >
        <h2 id="resimce-nedir" className="text-2xl font-bold">
          Resimce ne demek?
        </h2>
        <p className="mt-3 leading-7">
          Türk Dil Kurumunun{" "}
          <a href="https://sozluk.gov.tr/" className={linkClass}>
            Güncel Türkçe Sözlük
          </a>
          ’üne göre resimce, genellikle sanal yazışmalarda sözcüklerin yerine
          kullanılan simgelerin her biridir. Sözlük, eş anlamlısı olarak emoji
          sözcüğünü verir.
        </p>
      </section>
    </>
  );
}
