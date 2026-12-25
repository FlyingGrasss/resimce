/**
 * Computes the context-free score of each emoji from the human answers of
 * "On the Context-Free Ambiguity of Emoji" (epfl-dlab/emoji-ambiguity).
 * Run: node scripts/emoji/context-free.mts
 *
 * Score = 100 x (answers giving the most common word) / (all answers).
 * The repository states no data licence, so the raw file stays in data/raw
 * (git-ignored) and only our scores and answer counts are written.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { parseOccurrences } from "../../src/lib/emoji.ts";

const COMMIT = "48a1f1d936153ea1e55929c29f79252698175581";
const URL_ = `https://raw.githubusercontent.com/epfl-dlab/emoji-ambiguity/${COMMIT}/data/emoji_annotations.csv.gz`;
const SHA256 = "939ba3637822bf0d0ff04c5430e590233d44fe122c9e41d12fa3308efd488af1";
const HEADER = "WorkerID,FormId,Duration,emoji_index,emoji,word,category";
const RAW = new URL("../../data/raw/emoji-ambiguity/", import.meta.url);
const OUT = new URL("../../src/generated/emoji-context-free.json", import.meta.url);

/** Possible base forms of a plural, -ing or -ed word. */
function baseForms(word: string): string[] {
  const forms: string[] = [];
  if (word.endsWith("ies")) forms.push(word.slice(0, -3) + "y");
  if (word.endsWith("es")) forms.push(word.slice(0, -2));
  if (word.endsWith("s") && !word.endsWith("ss")) forms.push(word.slice(0, -1));
  for (const ending of ["ing", "ed"]) {
    if (!word.endsWith(ending)) continue;
    const stem = word.slice(0, -ending.length);
    forms.push(stem, stem + "e");
    if (ending === "ed" && stem.endsWith("i")) forms.push(stem.slice(0, -1) + "y");
    if (/([^aeiou])\1$/.test(stem)) forms.push(stem.slice(0, -1));
  }
  return forms.filter((form) => form.length >= 3);
}

/**
 * Lower-cases the answers and counts a plural, -ing or -ed form as its base
 * word, but only when someone gave that base word for the same emoji.
 */
export function agreementScore(answers: string[]): number {
  const words = answers.map((answer) => answer.trim().toLowerCase().replace(/\s+/g, " "));
  const given = new Set(words);
  const counts = new Map<string, number>();
  for (const word of words) {
    let base = word;
    for (let next: string | undefined = word; next; ) {
      base = next;
      next = baseForms(base).find((form) => given.has(form));
    }
    counts.set(base, (counts.get(base) ?? 0) + 1);
  }
  return Math.round((100 * Math.max(...counts.values())) / words.length);
}

async function main() {
  await mkdir(RAW, { recursive: true });
  const file = new URL("emoji_annotations.csv.gz", RAW);
  if (!existsSync(file)) {
    const response = await fetch(URL_);
    if (!response.ok) throw new Error(`${response.status} ${URL_}`);
    await writeFile(file, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = await readFile(file);
  if (createHash("sha256").update(bytes).digest("hex") !== SHA256) {
    throw new Error("emoji_annotations.csv.gz does not match the pinned hash");
  }

  const csv = gunzipSync(bytes, { maxOutputLength: 20_000_000 }).toString("utf8");
  const [header, ...rows] = csv.trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw new Error("Unexpected columns");

  // Keyed by our id, so the spelling with or without VS16 does not matter.
  const answers = new Map<string, string[]>();
  const unmatched = new Set<string>();
  for (const row of rows) {
    const cells = row.split(",");
    if (cells.length !== 7) throw new Error("Unexpected row length");
    const glyph = cells[4]!;
    const word = cells[5]!;
    if (word.trim() === "") continue;
    // A bare ©, ® or ™ is text for our parser, but here it names the emoji.
    const [found, ...others] = parseOccurrences(/^[©®™]$/u.test(glyph) ? glyph + "\uFE0F" : glyph);
    if (!found?.emojiId || others.length > 0 || found.glyph.length < glyph.length) {
      unmatched.add(glyph);
      continue;
    }
    answers.set(found.emojiId, [...(answers.get(found.emojiId) ?? []), word]);
  }

  const scores = Object.fromEntries(
    [...answers]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, words]) => [id, [agreementScore(words), words.length]]),
  );
  await writeFile(OUT, `${JSON.stringify(scores)}\n`);

  const values = Object.values(scores).map(([score]) => score!).sort((a, b) => a - b);
  const counts = [...answers.values()].map((words) => words.length).sort((a, b) => a - b);
  console.log({
    answers: rows.length,
    emoji: values.length,
    unmatched: [...unmatched],
    answersPerEmoji: [counts[0], counts[counts.length >> 1], counts.at(-1)],
    score: { min: values[0], median: values[values.length >> 1], max: values.at(-1) },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
