import type { EmojiEntry, LocaleCode } from "./contracts.ts";
import { parseOccurrences } from "./emoji.ts";

/** Lower-cases with the casing rules of the given language and evens out spacing and apostrophes. */
export function normalizeText(text: string, locale = "tr"): string {
  const lower = text
    .normalize("NFC")
    .toLocaleLowerCase(locale)
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  // The Chuvash source mixes Latin look-alikes with the Cyrillic letters.
  return locale === "cv" ? lower.replaceAll("ă", "ӑ").replaceAll("ĕ", "ӗ").replaceAll("ç", "ҫ") : lower;
}

interface IndexedEntry {
  entry: EmojiEntry;
  name: string;
  keywords: string[];
  localNames: [LocaleCode, string][];
}

export interface SearchIndex {
  items: IndexedEntry[];
  byId: Map<string, EmojiEntry>;
}

export function buildSearchIndex(entries: EmojiEntry[]): SearchIndex {
  return {
    items: entries.map((entry) => ({
      entry,
      name: normalizeText(entry.trName),
      keywords: entry.trKeywords.map((keyword) => normalizeText(keyword)),
      localNames: (Object.keys(entry.names) as LocaleCode[]).flatMap((locale) => {
        const { text } = entry.names[locale];
        return text === null ? [] : [[locale, normalizeText(text, locale)] as [LocaleCode, string]];
      }),
    })),
    byId: new Map(entries.map((entry) => [entry.id, entry])),
  };
}

/** Lower is better; null means no match. */
function rank(item: IndexedEntry, query: string, localQueries: Map<LocaleCode, string>): number | null {
  if (item.name === query) return 0;
  if (item.name.startsWith(query)) return 1;
  if (item.keywords.includes(query)) return 2;
  if (item.name.includes(` ${query}`)) return 3;
  if (item.localNames.some(([locale, name]) => name === localQueries.get(locale))) return 4;
  if (item.keywords.some((keyword) => keyword.startsWith(query))) return 5;
  if (item.name.includes(query) || item.keywords.some((keyword) => keyword.includes(query))) return 6;
  if (item.localNames.some(([locale, name]) => name.includes(localQueries.get(locale)!))) return 7;
  return null;
}

const stripVariation = (text: string) => text.replace(/[\uFE0E\uFE0F]/g, "");

/** Searches by pasted emoji, or by Turkish name, keyword and other-language name. */
export function searchEmoji(index: SearchIndex, rawQuery: string, group: string | null = null): EmojiEntry[] {
  const inGroup = (entry: EmojiEntry) => group === null || entry.group === group;

  const pasted = parseOccurrences(rawQuery);
  if (pasted.length > 0) {
    const ids = new Set(pasted.map((occurrence) => occurrence.emojiId));
    return [...ids].flatMap((id) => {
      const entry = id === null ? undefined : index.byId.get(id);
      return entry && inGroup(entry) ? [entry] : [];
    });
  }

  // Symbols such as a bare © are text in a sentence but can still be looked up.
  const symbol = stripVariation(rawQuery.trim());
  const exact = index.items.find(({ entry }) => stripVariation(entry.glyph) === symbol);
  if (exact) return inGroup(exact.entry) ? [exact.entry] : [];

  const query = normalizeText(rawQuery);
  const candidates = index.items.filter((item) => inGroup(item.entry));
  if (query === "") return candidates.map((item) => item.entry);

  const localQueries = new Map(
    (["az", "uz", "tk", "kk", "ky", "ba", "cv", "ug"] satisfies LocaleCode[]).map(
      (locale) => [locale as LocaleCode, normalizeText(rawQuery, locale)] as const,
    ),
  );
  return candidates
    .flatMap((item) => {
      const score = rank(item, query, localQueries);
      return score === null ? [] : [{ entry: item.entry, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map((result) => result.entry);
}
