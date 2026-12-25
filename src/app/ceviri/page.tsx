import type { Metadata } from "next";
import { Translator } from "./translator";

export const metadata: Metadata = {
  title: "Çeviri",
  description:
    "Resimce (emoji) içeren bir Türkçe cümleyi resimcesiz, düz Türkçeye çevirmeyi deneyin.",
};

export default function TranslationPage() {
  return (
    <>
      <div className="max-w-reading">
        <h1 className="text-4xl font-bold leading-tight tracking-tight">
          Çeviri
        </h1>
        <p className="mt-4 text-lg leading-8">
          Resimce (emoji) içeren bir cümle yazın, aynı cümleyi resimcesiz
          Türkçeyle okuyun.
        </p>
      </div>
      <Translator />
    </>
  );
}
