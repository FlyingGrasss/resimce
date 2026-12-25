/**
 * Finds emoji with the site's own parser, so training and the site always agree.
 * stdin: JSONL {id, text}. stdout: JSONL {id, occ: [{ordinal, emojiId, glyph, before, after}]}.
 */
import { createInterface } from "node:readline";
import { parseOccurrences } from "../src/lib/emoji.ts";

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line) continue;
  const { id, text } = JSON.parse(line);
  const occ = parseOccurrences(text).map((o) => ({
    ordinal: o.ordinal,
    emojiId: o.emojiId,
    glyph: o.glyph,
    before: text.slice(0, o.start),
    after: text.slice(o.end),
  }));
  process.stdout.write(`${JSON.stringify({ id, occ })}\n`);
}
