/**
 * Shows the choices of the project's own models. A model picks one of the senses
 * for each emoji. It does not write sentences, so the plain text is the original
 * line with the sense in brackets. The models are trained in training/.
 */
import { contextFreeScore } from "./context-free.ts";
import type { Meaning, TranslationResult } from "./contracts.ts";
import { parseOccurrences } from "./emoji.ts";
import { emojiLines } from "./lines.ts";

export interface Prediction {
  ordinal: number;
  sense: string;
  probabilities: number[];
}

/** Below this probability the choice is shown as uncertain. */
export const MIN_PROBABILITY = 0.4;

const SENSES: Record<string, { name: string; inline: string; meaning: string }> = {
  sevgi: { name: "Sevgi / beğeni", inline: "sevgiyle", meaning: "sevgi, beğeni veya özlem" },
  tesekkur: { name: "Teşekkür", inline: "teşekkür ederek", meaning: "teşekkür ve minnet" },
  mizah: { name: "Mizah / gülme", inline: "gülerek", meaning: "gülme veya şaka" },
  alay: { name: "Alay / iğneleme", inline: "alay ederek", meaning: "alay veya iğneleme" },
  uzuntu: { name: "Üzüntü", inline: "üzülerek", meaning: "üzüntü veya hayal kırıklığı" },
  ofke: { name: "Öfke", inline: "öfkeyle", meaning: "öfke veya şikâyet" },
  onay: { name: "Onay / destek", inline: "destekleyerek", meaning: "onay veya destek" },
  kutlama: { name: "Sevinç / kutlama", inline: "sevinçle", meaning: "sevinç veya kutlama" },
  rica_dua: { name: "Rica / dua", inline: "dileyerek", meaning: "rica, dua veya dilek" },
  saskinlik: { name: "Şaşkınlık / merak", inline: "şaşırarak", meaning: "şaşkınlık veya merak" },
  nesne: { name: "Nesne / düz anlam", inline: "", meaning: "çizilen şeyin kendisi" },
};

/** Each line is read alone, as in training, where a text was one short message. */
export function linesToRead(text: string): string[] {
  return emojiLines(text, parseOccurrences(text)).map(({ body }) => body);
}

/** `byLine` has the predictions for each line of `linesToRead`, in that order. */
export function translateWithPredictions(
  text: string,
  byLine: Prediction[][],
  version: string,
): TranslationResult {
  const occurrences = parseOccurrences(text);
  const meanings: Meaning[] = [];
  const lines: TranslationResult["lines"] = [];
  let ordinal = 0;

  for (const [index, { line, body }] of emojiLines(text, occurrences).entries()) {
    const found = parseOccurrences(body);
    const predictions = new Map((byLine[index] ?? []).map((p) => [p.ordinal, p]));
    let plain = "";
    let end = 0;
    let previous = "";
    for (const o of found) {
      const prediction = predictions.get(o.ordinal);
      const probability = prediction ? Math.max(...prediction.probabilities) : 0;
      const sense = prediction && SENSES[prediction.sense];
      const certain = sense !== undefined && probability >= MIN_PROBABILITY;
      const percent = `%${Math.round(probability * 100)}`;
      meanings.push({
        ordinal,
        sense: certain ? sense.name : "Belirsiz",
        gloss: !prediction
          ? "Bu resimce modelin sözlüğünde bulunmuyor."
          : certain
            ? `Model bu resimceyi ${sense.meaning} olarak yorumladı. Modelin bu seçime verdiği olasılık ${percent}.`
            : `Model bu cümlede tek bir anlam seçemedi.${sense ? ` En yakın bulduğu anlam: ${sense.meaning} (${percent}).` : ""}`,
        kind: !certain ? "uncertain" : prediction?.sense === "nesne" ? "literal" : "contextual",
      });
      ordinal += 1;

      const between = body.slice(end, o.start);
      const inline = certain ? sense.inline : "";
      plain += between;
      // A run such as 😂😂😂 gets one bracket.
      if (inline && !(between.trim() === "" && inline === previous)) plain += ` (${inline}) `;
      if (inline || between.trim() !== "") previous = inline;
      end = o.end;
    }
    plain += body.slice(end);
    lines.push({
      line,
      text: plain.replace(/\s+/g, " ").replace(/\s+([.,!?…])/g, "$1").trim() || "(Anlamı belirsiz)",
    });
  }

  const interpreted = meanings.filter((m) => m.kind !== "uncertain").length;
  return {
    engine: "project",
    version: version,
    lines,
    meanings,
    index: {
      methodVersion: version,
      contextual: meanings.length > 0 ? (100 * interpreted) / meanings.length : null,
      contextFree: contextFreeScore(occurrences),
      survey: null,
    },
  };
}
