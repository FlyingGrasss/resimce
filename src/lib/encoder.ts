/**
 * Prepares a message for the project's neural models. The browser (small model)
 * and model-server/ (large model) both run this file. It must stay equal to
 * `pair` in training/bert.py and to its WordPiece tokenizer; a test checks it.
 */
import { parseOccurrences } from "./emoji.ts";
import type { Prediction } from "./project-model.ts";

export interface EncoderData {
  classes: string[];
  vocab: string[];
  /** Turkish CLDR name of each emoji, without VS16. */
  names: Record<string, string>;
}

export interface Encoder {
  classes: string[];
  ids: Map<string, number>;
  names: Record<string, string>;
  glyph: RegExp;
}

export interface EncoderInput {
  ordinals: number[];
  /** Row-major, `ordinals.length` rows of `width` tokens. */
  width: number;
  inputIds: BigInt64Array;
  tokenTypeIds: BigInt64Array;
  attentionMask: BigInt64Array;
}

const MAX_TOKENS = 128;
const MAX_WORD = 100;

export function createEncoder({ classes, vocab, names }: EncoderData): Encoder {
  const glyphs = Object.keys(names)
    .filter((g) => g.codePointAt(0)! > 0x2000)
    .sort((a, b) => [...b].length - [...a].length)
    .map((g) => g.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return {
    classes,
    ids: new Map(vocab.map((token, id) => [token, id])),
    names,
    glyph: new RegExp(glyphs.join("|"), "gu"),
  };
}

/** Masks identifiers as in training. The emoji and their order do not change. */
function normalise(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/g, " ")
    .replace(/(?:https?:\/\/|www\.)[!-~]+/gi, " ")
    .replace(/@[A-Za-z0-9_]+/g, "@USER")
    .replace(/[0-9]+(?:[.,:][0-9]+)*(?!\uFE0F?\u20E3)(?![0-9])/g, "0")
    .replace(/\s+/g, " ")
    .trim();
}

/** The models do not know most emoji, so each one is written with its name. */
function named({ glyph, names }: Encoder, text: string): string {
  return text
    .replaceAll("\uFE0F", "")
    .replace(glyph, (g) => ` (${names[g]}) `)
    .replace(/\s+/g, " ")
    .trim();
}

function wordPieces({ ids }: Encoder, text: string): number[] {
  const unknown = ids.get("[UNK]")!;
  const out: number[] = [];
  const clean = text.replace(/[\0\uFFFD]|(?![\t\n\r])\p{C}/gu, "").replace(/\p{Script=Han}/gu, " $& ");
  for (const [word] of clean.matchAll(/[\p{P}$+<=>^`|~]|[^\s\p{P}$+<=>^`|~]+/gu)) {
    const chars = [...word];
    const pieces: number[] = [];
    let start = 0;
    while (start < chars.length && chars.length <= MAX_WORD) {
      let end = chars.length;
      let id: number | undefined;
      for (; end > start; end -= 1) {
        id = ids.get((start ? "##" : "") + chars.slice(start, end).join(""));
        if (id !== undefined) break;
      }
      if (id === undefined) break;
      pieces.push(id);
      start = end;
    }
    out.push(...(start === chars.length ? pieces : [unknown]));
  }
  return out;
}

/** One row per emoji that is in the dictionary; null when there is none. */
export function encodeText(encoder: Encoder, raw: string): EncoderInput | null {
  const text = normalise(raw);
  const known = parseOccurrences(text).filter((o) => o.emojiId !== null);
  if (known.length === 0) return null;
  const cls = encoder.ids.get("[CLS]")!;
  const sep = encoder.ids.get("[SEP]")!;
  const rows = known.map((o) => {
    const marked = `${text.slice(0, o.start)} [ ${o.glyph} ] ${text.slice(o.end)}`;
    const second = wordPieces(encoder, named(encoder, o.glyph));
    const first = wordPieces(encoder, named(encoder, marked)).slice(0, MAX_TOKENS - 3 - second.length);
    return { ids: [cls, ...first, sep, ...second, sep], firstLength: first.length + 2 };
  });
  const width = Math.max(...rows.map((r) => r.ids.length));
  const inputIds = new BigInt64Array(rows.length * width);
  const tokenTypeIds = new BigInt64Array(rows.length * width);
  const attentionMask = new BigInt64Array(rows.length * width);
  rows.forEach((row, r) =>
    row.ids.forEach((id, i) => {
      inputIds[r * width + i] = BigInt(id);
      tokenTypeIds[r * width + i] = i < row.firstLength ? 0n : 1n;
      attentionMask[r * width + i] = 1n;
    }),
  );
  return { ordinals: known.map((o) => o.ordinal), width, inputIds, tokenTypeIds, attentionMask };
}

/** Turns the model's raw scores into one prediction per row. */
export function decodeLogits(encoder: Encoder, ordinals: number[], logits: Float32Array): Prediction[] {
  const size = encoder.classes.length;
  return ordinals.map((ordinal, r) => {
    const scores = [...logits.subarray(r * size, (r + 1) * size)];
    const top = Math.max(...scores);
    const exp = scores.map((s) => Math.exp(s - top));
    const sum = exp.reduce((a, b) => a + b, 0);
    return { ordinal, sense: encoder.classes[exp.indexOf(1)]!, probabilities: exp.map((e) => e / sum) };
  });
}
