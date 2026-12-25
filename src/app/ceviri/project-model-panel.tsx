/**
 * The only place that knows about the project's own model.
 * Once it is trained, run the local inference function on `submittedText` here
 * and show its TranslationResult with <ResultView>, as the Gemini panel does.
 * emojiLines() gives the lines to translate; contextFreeScore() fills the
 * context-free part of its index.
 */
export function ProjectModelPanel({
  submittedText,
}: {
  submittedText: string | null;
}) {
  return (
    <div className="mt-4 space-y-3 leading-7">
      <p className="font-medium">Bu model henüz eğitilmedi.</p>
      <p className="text-muted">
        {submittedText === null
          ? "Model hazır olduğunda çevirisi burada, Gemini’nin çevirisinin yanında yer alacak."
          : "Bu nedenle yazdığınız metin için gösterebileceğimiz bir çeviri yok."}
      </p>
    </div>
  );
}
