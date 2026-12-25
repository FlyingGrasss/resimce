import type {
  IndexBreakdown,
  MeaningKind,
  Occurrence,
  TranslationResult,
} from "@/lib/contracts";

const kindLabels: Record<MeaningKind, string> = {
  contextual: "Cümleye göre yorumlandı",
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
          Sistemin bu cümlede yorumlayabildiği resimcelerin payıdır. Yorumların
          doğru olup olmadığını göstermez.
        </dd>
      </div>
      <div className="py-4">
        <dt className="font-medium">Tek başına anlaşılırlık</dt>
        <dd className="mt-1 text-xl font-bold">
          {formatScore(contextFree?.score ?? null)}
        </dd>
        <dd className="mt-1 text-sm leading-6 text-muted">
          Resimcelerin cümle olmadan ne kadar anlaşıldığını gösterir.
          {contextFree &&
            ` ${contextFree.total} resimceden ${contextFree.covered} tanesi için puan bulundu.`}
        </dd>
      </div>
    </dl>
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

  return (
    <div className="mt-4 space-y-8 wrap-anywhere">
      <div>
        <p className="text-sm leading-6 text-muted">Yazdığınız cümle: {text}</p>
        <h3 className="mt-4 text-sm font-medium">Düz Türkçe</h3>
        <p className="mt-1 text-xl leading-8">{result.plainText}</p>
      </div>

      <div>
        <h3 className="text-sm font-medium">Resimcelerin anlamı</h3>
        <ul className="mt-3 space-y-4">
          {result.meanings.map(({ ordinal, gloss, kind }) => (
            <li key={ordinal} className="flex gap-3">
              <span className="text-2xl leading-8">
                {glyphs.get(ordinal) ?? `${ordinal + 1}.`}
              </span>
              <div className="min-w-0">
                <p className="leading-7">{gloss}</p>
                <p className="text-sm text-muted">{kindLabels[kind]}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-medium">Anlaşılırlık puanları</h3>
        <Scores index={result.index} />
      </div>

      <p className="text-sm text-muted">Kullanılan sürüm: {result.version}</p>
    </div>
  );
}
