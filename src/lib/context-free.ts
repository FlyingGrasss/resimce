import data from "../generated/emoji-context-free.json" with { type: "json" };
import type { ContextFreeScore, EmojiScore, Occurrence } from "./contracts.ts";

const withoutVs16 = (id: string) => id.replaceAll("-FE0F", "");

/** [score, number of answers] by emoji id without VS16. */
const scores = new Map(
  Object.entries(data as unknown as Record<string, [number, number]>).map(
    ([id, value]) => [withoutVs16(id), value] as const,
  ),
);

/**
 * Drops skin tones and a trailing woman/man sign. Those only vary the same
 * sign; 👩‍🚀 and 🧑‍🚀 are separate signs in the data, so they are not mixed.
 */
const baseId = (id: string) =>
  id.replace(/-1F3F[B-F]/g, "").replace(/-200D-(?:2640|2642)$/, "");

export function emojiScore(emojiId: string | null): EmojiScore | null {
  if (emojiId === null) return null;
  const id = withoutVs16(emojiId);
  const base = baseId(id);
  const own = scores.get(id);
  const found = own ?? scores.get(base);
  if (!found) return null;
  return { score: found[0], answers: found[1], fromBase: !own };
}

/** Shared by every translation engine. The mean counts repeated emoji again. */
export function contextFreeScore(occurrences: Occurrence[]): ContextFreeScore {
  const items = occurrences.map(({ emojiId }) => emojiScore(emojiId));
  const known = items.filter((item) => item !== null);
  return {
    score:
      known.length === 0
        ? null
        : known.reduce((sum, { score }) => sum + score, 0) / known.length,
    covered: known.length,
    total: occurrences.length,
    items,
  };
}
