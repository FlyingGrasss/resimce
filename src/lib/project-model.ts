/**
 * The project's own model: TF-IDF and logistic regression, trained in training/.
 * It chooses one of the senses for each emoji. It does not write sentences, so
 * the plain text is the original line with the sense in brackets.
 * The feature code must stay equal to training/infer.mjs; tests check parity.
 */
import { contextFreeScore } from "./context-free.ts";
import type { Meaning, TranslationResult } from "./contracts.ts";
import { parseOccurrences } from "./emoji.ts";
import { emojiLines } from "./lines.ts";

interface ExportedBlock {
  features: string[];
  idf?: number[];
}

export interface ExportedModel {
  classes: string[];
  blocks: Record<string, ExportedBlock>;
  intercept: number[];
  scale: number;
  /** Base64 of little-endian int16 weights, feature by class. */
  coef: string;
}

export interface ProjectModel {
  classes: string[];
  intercept: number[];
  blocks: Record<string, { index: Map<string, number>; idf?: number[]; offset: number }>;
  weight: (feature: number, sense: number) => number;
}

export interface Prediction {
  ordinal: number;
  sense: string;
  probabilities: number[];
}

/** Below this probability the choice is shown as uncertain. */
export const MIN_PROBABILITY = 0.4;
export const PROJECT_MODEL_VERSION = "resimce-1";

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

const LETTER = "a-zçğıöşüâîû";
const TOKEN = new RegExp(`[${LETTER}]+|0|[!?]|\\.{2,}`, "g");
const REPEAT = new RegExp(`([${LETTER}])\\1{2,}`, "g");

function tokens(text: string): string[] {
  const clean = text
    .normalize("NFC")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/g, " ")
    .replace(/(?:https?:\/\/|www\.)[!-~]+/gi, " ")
    .replace(/@[A-Za-z0-9_]+/g, " ")
    .replaceAll("İ", "i")
    .replaceAll("I", "ı")
    .toLowerCase()
    .replace(/[0-9]+/g, "0")
    .replace(REPEAT, "$1$1");
  return (clean.match(TOKEN) ?? []).map((t) => (t[0] === "." ? ".." : t));
}

export function loadModel(json: ExportedModel): ProjectModel {
  const bytes = Uint8Array.from(atob(json.coef), (ch) => ch.charCodeAt(0));
  const coef = new DataView(bytes.buffer);
  const blocks: ProjectModel["blocks"] = {};
  let offset = 0;
  for (const [name, { features, idf }] of Object.entries(json.blocks)) {
    blocks[name] = { index: new Map(features.map((f, i) => [f, i])), idf, offset };
    offset += features.length;
  }
  const width = json.classes.length;
  return {
    classes: json.classes,
    intercept: json.intercept,
    blocks,
    weight: (feature, sense) => coef.getInt16(2 * (feature * width + sense), true) * json.scale,
  };
}

function add(scores: number[], model: ProjectModel, name: string, features: string[]) {
  const block = model.blocks[name];
  if (!block) return;
  const { index, idf, offset } = block;
  const counts = new Map<number, number>();
  for (const feature of features) {
    const i = index.get(feature);
    if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  const values = [...counts].map(
    ([i, n]): [number, number] => [i, idf ? (1 + Math.log(n)) * idf[i]! : 1],
  );
  const norm = idf ? Math.hypot(...values.map(([, v]) => v)) || 1 : 1;
  for (const [i, v] of values) {
    for (let k = 0; k < scores.length; k += 1) {
      scores[k]! += (v / norm) * model.weight(offset + i, k);
    }
  }
}

/** One prediction per emoji that is in the dictionary. */
export function predict(model: ProjectModel, text: string): Prediction[] {
  const all = parseOccurrences(text);
  const known = all.filter((o) => o.emojiId !== null);
  const ids = [...new Set(known.map((o) => o.emojiId))];
  const glyphs = [...new Set(all.map((o) => o.glyph))].sort((a, b) => b.length - a.length);
  const strip = (part: string) => glyphs.reduce((t, g) => t.replaceAll(g, " "), part);
  return known.map((o) => {
    const left = strip(text.slice(0, o.start));
    const before = tokens(left);
    const words = tokens(`${left} ${strip(text.slice(o.end))}`);
    const chars = words
      .filter((t) => t.length > 1 && t !== "..")
      .flatMap((t) => {
        const padded = ` ${t} `;
        return [3, 4].flatMap((n) =>
          Array.from({ length: Math.max(0, padded.length - n + 1) }, (_, i) => padded.slice(i, i + n)),
        );
      });
    const scores = [...model.intercept];
    add(scores, model, "word", [
      ...words,
      ...words.slice(1).map((t, i) => `${words[i]} ${t}`),
      ...before.slice(-3).map((t) => `<${t}`),
    ]);
    add(scores, model, "char", chars);
    add(scores, model, "emoji", [
      `e=${o.emojiId}`,
      ...ids.filter((id) => id !== o.emojiId).map((id) => `n=${id}`),
    ]);
    const top = Math.max(...scores);
    const exp = scores.map((s) => Math.exp(s - top));
    const sum = exp.reduce((a, b) => a + b, 0);
    return {
      ordinal: o.ordinal,
      sense: model.classes[exp.indexOf(1)]!,
      probabilities: exp.map((e) => e / sum),
    };
  });
}

/** Each line is read alone, as in training, where a text was one short message. */
export function translateWithProjectModel(model: ProjectModel, text: string): TranslationResult {
  const occurrences = parseOccurrences(text);
  const meanings: Meaning[] = [];
  const lines: TranslationResult["lines"] = [];
  let ordinal = 0;

  for (const { line, body } of emojiLines(text, occurrences)) {
    const found = parseOccurrences(body);
    const predictions = new Map(predict(model, body).map((p) => [p.ordinal, p]));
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
    version: PROJECT_MODEL_VERSION,
    lines,
    meanings,
    index: {
      methodVersion: PROJECT_MODEL_VERSION,
      contextual: meanings.length > 0 ? (100 * interpreted) / meanings.length : null,
      contextFree: contextFreeScore(occurrences),
      survey: null,
    },
  };
}
