/**
 * Reference inference for the exported model; port this file to src/ as it is.
 * Run `node training/infer.mjs <model folder>` to check it against parity.json.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseOccurrences } from "../src/lib/emoji.ts";

const LETTER = "a-zçğıöşüâîû";
const TOKEN = new RegExp(`[${LETTER}]+|0|[!?]|\\.{2,}`, "g");
const REPEAT = new RegExp(`([${LETTER}])\\1{2,}`, "g");

export function tokens(text) {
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

export function loadModel(json) {
  const bytes = Uint8Array.from(atob(json.coef), (ch) => ch.charCodeAt(0));
  const coef = new DataView(bytes.buffer);
  const blocks = {};
  let offset = 0;
  for (const [name, { features, idf }] of Object.entries(json.blocks)) {
    blocks[name] = { index: new Map(features.map((f, i) => [f, i])), idf, offset };
    offset += features.length;
  }
  return { ...json, blocks, weight: (f, k) => coef.getInt16(2 * (f * json.classes.length + k), true) * json.scale };
}

/** Adds one block's features to the class scores. Unknown and blocked words are not in the vocabulary. */
function add(scores, model, name, features) {
  const { index, idf, offset } = model.blocks[name];
  const counts = new Map();
  for (const f of features) {
    const i = index.get(f);
    if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  const values = [...counts].map(([i, n]) => [i, idf ? (1 + Math.log(n)) * idf[i] : 1]);
  const norm = idf ? Math.hypot(...values.map(([, v]) => v)) || 1 : 1;
  for (const [i, v] of values) {
    for (let k = 0; k < scores.length; k++) scores[k] += (v / norm) * model.weight(offset + i, k);
  }
}

export function predict(model, text) {
  const all = parseOccurrences(text);
  const known = all.filter((o) => o.emojiId);
  const ids = [...new Set(known.map((o) => o.emojiId))];
  const glyphs = [...new Set(all.map((o) => o.glyph))].sort((a, b) => b.length - a.length);
  const strip = (part) => glyphs.reduce((t, g) => t.replaceAll(g, " "), part);
  return known.map((o) => {
    const before = tokens(strip(text.slice(0, o.start)));
    const words = tokens(`${strip(text.slice(0, o.start))} ${strip(text.slice(o.end))}`);
    const chars = words.filter((t) => t.length > 1 && t !== "..").flatMap((t) => {
      const padded = ` ${t} `;
      return [3, 4].flatMap((n) =>
        Array.from({ length: Math.max(0, padded.length - n + 1) }, (_, i) => padded.slice(i, i + n)));
    });
    const scores = [...model.intercept];
    add(scores, model, "word", [
      ...words,
      ...words.slice(1).map((t, i) => `${words[i]} ${t}`),
      ...before.slice(-3).map((t) => `<${t}`),
    ]);
    add(scores, model, "char", chars);
    add(scores, model, "emoji", [`e=${o.emojiId}`, ...ids.filter((id) => id !== o.emojiId).map((id) => `n=${id}`)]);
    const top = Math.max(...scores);
    const exp = scores.map((s) => Math.exp(s - top));
    const sum = exp.reduce((a, b) => a + b, 0);
    const probabilities = exp.map((e) => e / sum);
    return { ordinal: o.ordinal, emojiId: o.emojiId, probabilities, sense: model.classes[exp.indexOf(1)] };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (name) => JSON.parse(readFileSync(join(process.argv[2], name), "utf8"));
  const model = loadModel(read("model.json"));
  const { tolerance, cases } = read("parity.json");
  let worst = 0;
  for (const c of cases) {
    const got = predict(model, c.text).find((p) => p.ordinal === c.ordinal);
    worst = Math.max(worst, ...c.probabilities.map((p, k) => Math.abs(p - got.probabilities[k])));
  }
  console.log(`parity: ${cases.length} cases, largest probability difference ${worst.toFixed(5)} (limit ${tolerance})`);
  if (!(worst <= tolerance)) process.exit(1);
}
