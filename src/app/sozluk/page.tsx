import manifest from "@/generated/emoji-manifest.json";
import { pageMetadata } from "@/lib/site";
import { DictionaryBrowser } from "./dictionary-browser";

export const metadata = pageMetadata({
  title: "Türkçe Resimce Sözlüğü",
  description: "Her resimce (emoji) için Türkçe ad, anahtar sözcükler ve sekiz Türk dilindeki karşılıklar.",
  path: "/sozluk",
});

export default function DictionaryPage() {
  return (
    <>
      <div className="max-w-reading">
        <h1 className="text-4xl font-bold leading-tight tracking-tight">Türkçe Resimce Sözlüğü</h1>
        <p className="mt-4 leading-7">
          Sözlükte {manifest.counts.fullyQualified.toLocaleString("tr")} resimce (emoji) ile ten rengi ve
          saç için {manifest.counts.components} parça bulunmaktadır. Bunları Türkçe adlarıyla veya sekiz
          Türk dilindeki adlarıyla arayabilirsiniz. Kaynakta bulunmayan adlar boş bırakılır.
        </p>
      </div>

      <DictionaryBrowser />

      <p className="mt-12 border-t border-border pt-6 text-sm leading-6 text-muted">
        Kaynak: Unicode Emoji {manifest.emojiVersion} ve Unicode CLDR {manifest.cldrVersion}.{" "}
        <a
          href="https://www.unicode.org/license.txt"
          className="underline underline-offset-4 hover:text-text"
        >
          Unicode Lisansı v3
        </a>
        . Resimcelerin görünümü cihazınıza göre değişir; bazıları cihazınızda görünmeyebilir.
      </p>
    </>
  );
}
