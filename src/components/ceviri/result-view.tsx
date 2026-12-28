import Link from "next/link";
import type {
  EmojiScore,
  IndexBreakdown,
  Meaning,
  MeaningKind,
  Occurrence,
  TranslationResult,
} from "@/lib/contracts";
import { emojiLines, isMultiline } from "@/lib/lines";

const kindLabels: Record<MeaningKind, string> = {
  contextual: "Metne göre yorumlandı",
  literal: "Doğrudan anlamıyla kullanıldı",
  fallback: "Yalnızca genel anlamı verildi",
  uncertain: "Anlamı belirsiz kaldı",
};

/** Scores are on a 0-100 scale; a missing score is never shown as 0. */
const formatScore = (score: number) => `%${Math.round(score)}`;
const NOT_MEASURED = "Henüz ölçülmedi";
const NO_DATA = "Bu resimce için veri yok";

function Scores({ index }: { index: IndexBreakdown }) {
  const { contextual, contextFree } = index;

  return (
    <dl className="mt-3 divide-y divide-border border-y border-border">
      <div className="py-4">
        <dt className="font-medium">Bağlam içinde yorumlama oranı</dt>
        <dd className="mt-1 text-xl font-bold">
          {contextual === null ? NOT_MEASURED : formatScore(contextual)}
        </dd>
        <dd className="mt-1 text-sm leading-6 text-muted">
          Sistemin bu metinde yorumlayabildiği resimcelerin payıdır. Yorumların
          doğru olup olmadığını göstermez.
        </dd>
      </div>
      <div className="py-4">
        <dt className="font-medium">Tek başına anlaşılırlık</dt>
        <dd className="mt-1 text-xl font-bold">
          {!contextFree
            ? NOT_MEASURED
            : contextFree.score !== null
              ? formatScore(contextFree.score)
              : contextFree.total === 1
                ? NO_DATA
                : "Bu resimceler için veri yok"}
        </dd>
        <dd className="mt-1 text-sm leading-6 text-muted">
          Resimceyi metin olmadan gören kişilerin yüzde kaçının aynı sözcükte
          birleştiğini gösterir.
          {contextFree &&
            contextFree.score !== null &&
            ` Metindeki ${contextFree.total} resimceden ${contextFree.covered} tanesinin puanının ortalamasıdır.`}{" "}
          Katılımcıların neredeyse tamamının ana dili Türkçe değil,
          İngilizcedir. Bu nedenle puan, kendi verimiz hazır olana kadar geçici
          bir ölçüdür.{" "}
          <Link
            href="/yontem#puanlar"
            className="underline underline-offset-4 hover:text-text"
          >
            Nasıl hesapladık?
          </Link>
        </dd>
      </div>
    </dl>
  );
}

/** Longer texts are shown smaller and the original starts folded. */
const LONG_TEXT = 300;

function PlainLines({
  text,
  occurrences,
  result,
}: {
  text: string;
  occurrences: Occurrence[];
  result: TranslationResult;
}) {
  const translations = new Map(
    result.lines.map((item) => [item.line, item.text]),
  );
  const lines = emojiLines(text, occurrences);

  if (!isMultiline(text)) {
    return lines.map(({ line, prefix }) => (
      <div key={line} className="mt-1">
        {prefix && <p className="text-sm leading-6 text-muted">{prefix}</p>}
        <p
          className={`w-fit max-w-full rounded-bubble rounded-br-sm bg-accent-soft px-4 py-2 ${
            text.length > LONG_TEXT ? "leading-7" : "text-xl leading-8"
          }`}
        >
          {translations.get(line)}
        </p>
      </div>
    ));
  }
  return (
    <>
      <p className="mt-1 text-sm leading-6 text-muted">
        Yalnızca resimce bulunan satırlar gösterilir. Üstte satırın aslı, altta
        düz Türkçesi yer alır.
      </p>
      <ol className="mt-3 divide-y divide-border border-y border-border">
        {lines.map(({ line, prefix, body }) => (
          <li key={line} className="py-3">
            {prefix && <p className="text-sm leading-6 text-muted">{prefix}</p>}
            <p className="leading-7 text-muted">
              <span className="sr-only">Aslı: </span>
              {body}
            </p>
            <p className="mt-1 leading-7">
              <span className="sr-only">Düz Türkçesi: </span>
              {translations.get(line)}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}

function describeEmojiScore(item: EmojiScore | null) {
  if (!item) return NO_DATA;
  const base = item.fromBase ? ", ten rengi veya cinsiyet belirtmeyen biçimin puanı" : "";
  return `${formatScore(item.score)} (${item.answers} yanıt${base})`;
}
/** Meanings after these start folded, so a long chat stays readable. */
const VISIBLE_MEANINGS = 10;

function MeaningList({
  meanings,
  glyphs,
  scores,
}: {
  meanings: Meaning[];
  glyphs: Map<number, string>;
  /** By ordinal; undefined when the engine did not measure them. */
  scores: (EmojiScore | null)[] | undefined;
}) {
  return (
    <ol className="mt-3 space-y-4">
      {meanings.map(({ ordinal, gloss, kind }) => (
        <li key={ordinal} className="flex gap-3">
          <span className="w-7 shrink-0 text-right text-sm leading-8 tabular-nums text-muted">
            {ordinal + 1}.
          </span>
          <span className="shrink-0 text-2xl leading-8">
            {glyphs.get(ordinal)}
          </span>
          <div className="min-w-0">
            <p className="leading-7">{gloss}</p>
            <p className="mt-1 text-sm leading-6 text-muted">
              {kindLabels[kind]}
            </p>
            {scores && (
              <p className="text-sm leading-6 text-muted">
                Tek başına anlaşılırlık:{" "}
                {describeEmojiScore(scores[ordinal] ?? null)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ResultView({
  text,
  occurrences,
  result,
}: {
  text: string;
  occurrences: Occurrence[];
  result: TranslationResult;
}) {
  const glyphs = new Map(
    occurrences.map(({ ordinal, glyph }) => [ordinal, glyph]),
  );

  const scores = result.index.contextFree?.items;
  const startOpen = text.length <= LONG_TEXT && !isMultiline(text);
  const folded = result.meanings.slice(VISIBLE_MEANINGS);

  return (
    <div className="mt-4 space-y-8 wrap-anywhere">
      <div>
        <details open={startOpen} className="text-sm leading-6 text-muted">
          <summary className="cursor-pointer">Yazdığınız metin</summary>
          <p className="mt-1 whitespace-pre-line">{text}</p>
        </details>
        <h3 className="mt-4 text-sm font-medium">Düz Türkçe</h3>
        <PlainLines text={text} occurrences={occurrences} result={result} />
        {result.lines.some((item) => item.experimental) && (
          <p className="mt-2 text-sm leading-6 text-muted">
            <span className="font-medium text-text">Deneysel:</span> Yalnızca
            resimceden oluşan mesajların cümlesini ayrı bir model tahmin eder.
            Yanılabilir.
          </p>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium">Resimcelerin anlamı</h3>
        <MeaningList
          meanings={result.meanings.slice(0, VISIBLE_MEANINGS)}
          glyphs={glyphs}
          scores={scores}
        />
        {folded.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium">
              Diğer {folded.length} resimcenin anlamı
            </summary>
            <MeaningList meanings={folded} glyphs={glyphs} scores={scores} />
          </details>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium">Anlaşılırlık puanları</h3>
        <Scores index={result.index} />
      </div>

      <p className="text-sm text-muted">Kullanılan sürüm: {result.version}</p>
    </div>
  );
}
