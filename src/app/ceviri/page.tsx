import { pageMetadata } from "@/lib/site";
import { Translator } from "./translator";

export const metadata = pageMetadata({
  title: "Çeviri",
  description:
    "Resimce (emoji) içeren bir metni veya sohbeti yapıştırın, aynı metni resimcesiz, düz Türkçeyle okuyun.",
  path: "/ceviri",
});

export default function TranslationPage() {
  return (
    <>
      <div className="max-w-reading">
        <h1 className="text-4xl font-bold leading-tight tracking-tight">
          Çeviri
        </h1>
        <p className="mt-4 text-lg leading-8">
          Resimce (emoji) içeren bir metin yazın veya bir sohbeti yapıştırın,
          aynı metni resimcesiz Türkçeyle okuyun.
        </p>
      </div>
      <Translator />
    </>
  );
}
