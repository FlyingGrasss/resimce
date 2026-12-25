import sequences from "../generated/emoji-sequences.json" with { type: "json" };
import type { Occurrence } from "./contracts.ts";

const stripVs16 = (text: string) => text.replaceAll("\uFE0F", "");

/**
 * Dictionary ids keyed by the sequence without VS16. Unqualified and minimally
 * qualified forms differ from the canonical one only in VS16, so they share a key.
 */
const idByKey = new Map(
  sequences.split(" ").map((id) => {
    const glyph = String.fromCodePoint(...id.split("-").map((cp) => Number.parseInt(cp, 16)));
    return [stripVs16(glyph), id] as const;
  }),
);

/**
 * One pictograph in emoji style. ©, ® and ™ are text unless VS16 follows, and
 * VS15 right after any pictograph makes it text. Both rules apply before
 * joining, so a text symbol never hides the emoji it is joined to.
 */
const PICTOGRAPH = String.raw`(?![©®™](?!\uFE0F))\p{Extended_Pictographic}(?!\uFE0E)\uFE0F?\p{Emoji_Modifier}?\uFE0F?(?:[\u{E0020}-\u{E007E}]+\u{E007F}?)?`;

/** UTS #51 emoji sequence shapes. A digit, # or * counts only with the keycap mark. */
const CLUSTER = new RegExp(
  [
    String.raw`\p{Regional_Indicator}{1,2}`,
    String.raw`[0-9#*]\uFE0F?\u20E3`,
    String.raw`${PICTOGRAPH}(?:\u200D${PICTOGRAPH})*`,
    String.raw`\p{Emoji_Modifier}\uFE0F?`,
  ].join("|"),
  "gu",
);

/** Separates unknown emoji from plain text symbols such as ★, which are not emoji. */
function looksLikeEmoji(glyph: string): boolean {
  return glyph.codePointAt(0)! >= 0x1f000 || /[\uFE0F\u200D\p{Emoji_Modifier}]/u.test(glyph);
}

/**
 * Finds every emoji in the text, always taking the longest sequence.
 * A sequence that is not in the dictionary is one occurrence with a null id.
 */
export function parseOccurrences(text: string): Occurrence[] {
  const found: Occurrence[] = [];
  for (const match of text.matchAll(CLUSTER)) {
    const glyph = match[0];
    const start = match.index;
    const emojiId = idByKey.get(stripVs16(glyph)) ?? null;
    if (emojiId === null && !looksLikeEmoji(glyph)) continue;
    found.push({ ordinal: found.length, emojiId, glyph, start, end: start + glyph.length });
  }
  return found;
}
