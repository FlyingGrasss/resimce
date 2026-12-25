import type { EmojiEntry, LocaleCode } from "@/lib/contracts";

const LANGUAGES: { code: LocaleCode; label: string }[] = [
  { code: "az", label: "Azerbaycanca" },
  { code: "uz", label: "Özbekçe" },
  { code: "tk", label: "Türkmence" },
  { code: "kk", label: "Kazakça" },
  { code: "ky", label: "Kırgızca" },
  { code: "ba", label: "Başkurtça" },
  { code: "cv", label: "Çuvaşça" },
  { code: "ug", label: "Uygurca" },
];

export function EmojiDetail({ id, entry }: { id: string; entry: EmojiEntry }) {
  return (
    <div id={id} className="px-2 pb-6 pt-2 sm:pl-16">
      {entry.trKeywords.length > 0 && (
        <>
          <h3 className="text-sm font-medium">Anahtar sözcükler</h3>
          <p className="mt-1 break-words leading-7">{entry.trKeywords.join(", ")}</p>
        </>
      )}

      <h3 className="mt-4 text-sm font-medium">Ortak Türk alfabesiyle yazım</h3>
      <p className="mt-1 break-words leading-7">{entry.commonSpelling.text}</p>
      <p className="text-sm leading-6 text-muted">
        Bu alan Türkçe adın yazımını gösterir, çeviri değildir.
        {!entry.commonSpelling.reviewed && " Öğretmen incelemesi bekleniyor."}
      </p>

      <h3 className="mt-4 text-sm font-medium">Diğer Türk dillerinde</h3>
      <dl className="mt-1 divide-y divide-border">
        {LANGUAGES.map(({ code, label }) => {
          const { text } = entry.names[code];
          return (
            <div key={code} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2">
              <dt className="text-sm leading-6 text-muted">{label}</dt>
              <dd className="min-w-0 break-words leading-6">
                {text === null ? (
                  <span className="text-muted">Kaynakta ad yok</span>
                ) : (
                  <bdi lang={code} dir={code === "ug" ? "rtl" : "ltr"}>
                    {text}
                  </bdi>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
