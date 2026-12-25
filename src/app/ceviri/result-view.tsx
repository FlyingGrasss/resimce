import type {
  IndexBreakdown,
  Meaning,
  MeaningKind,
  Occurrence,
  TranslationResult,
} from "@/lib/contracts";

const kindLabels: Record<MeaningKind, string> = {
  contextual: "Metne göre yorumlandı",
  literal: "Doğrudan anlamıyla kullanıldı",
  fallback: "Yalnızca genel anlamı verildi",
  uncertain: "Anlamı belirsiz kaldı",
};

/** Scores are on a 0-100 scale; null means "not measured", never 0. */
function formatScore(score: number | null) {
  return score === null ? "Henüz ölçülmedi" : `%${Math.round(score)}`;
}

function Scores({ index }: { index: IndexBreakdown }) {
  const { contextual, contextFree } = index;

  return (
    <dl className="mt-3 divide-y divide-border border-y border-border">
      <div className="py-4">
        <dt className="font-medium">Bağlam içinde yorumlama oranı</dt>
        <dd className="mt-1 text-xl font-bold">{formatScore(contextual)}</dd>
        <dd className="mt-1 text-sm leading-6 text-muted">
          Sistemin bu metinde yorumlayabildiği resimcelerin payıdır. Yorumların
          doğru olup olmadığını göstermez.
        </dd>
      </div>
      <div className="py-4">
        <dt className="font-medium">Tek başına anlaşılırlık</dt>
        <dd className="mt-1 text-xl font-bold">
          {formatScore(contextFree?.score ?? null)}
        </dd>
        <dd className="mt-1 text-sm leading-6 text-muted">
          Resimcelerin metin olmadan ne kadar anlaşıldığını gösterir.
          {contextFree &&
            ` ${contextFree.total} resimceden ${contextFree.covered} tanesi için puan bulundu.`}
        </dd>
      </div>
    </dl>
  );
}

/** Longer texts are shown smaller and the original starts folded. */
const LONG_TEXT = 300;
/** Meanings after these start folded, so a long chat stays readable. */
const VISIBLE_MEANINGS = 10;

function MeaningList({
  meanings,
  glyphs,
}: {
  meanings: Meaning[];
  glyphs: Map<number, string>;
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
            <p className="text-sm text-muted">{kindLabels[kind]}</p>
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

  const isLong = text.length > LONG_TEXT;
  const folded = result.meanings.slice(VISIBLE_MEANINGS);

  return (
    <div className="mt-4 space-y-8 wrap-anywhere">
      <div>
        <details open={!isLong} className="text-sm leading-6 text-muted">
          <summary className="cursor-pointer">Yazdığınız metin</summary>
          <p className="mt-1 whitespace-pre-line">{text}</p>
        </details>
        <h3 className="mt-4 text-sm font-medium">Düz Türkçe</h3>
        <p
          className={`mt-1 whitespace-pre-line ${isLong ? "leading-7" : "text-xl leading-8"}`}
        >
          {result.plainText}
        </p>
      </div>

      <div>
        <h3 className="text-sm font-medium">Resimcelerin anlamı</h3>
        <MeaningList
          meanings={result.meanings.slice(0, VISIBLE_MEANINGS)}
          glyphs={glyphs}
        />
        {folded.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium">
              Diğer {folded.length} resimcenin anlamı
            </summary>
            <MeaningList meanings={folded} glyphs={glyphs} />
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
