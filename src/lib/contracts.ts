/** Shared data contracts. Types only: no runtime code or dependencies. */

export type LocaleCode = "az" | "uz" | "tk" | "kk" | "ky" | "ba" | "cv" | "ug";

/** ISO 15924 script code. */
export type ScriptCode = "Latn" | "Cyrl" | "Arab";

export interface LocalizedName {
  /** null when no sourced name exists; never fill with a guess. */
  text: string | null;
  script: ScriptCode;
}

export interface EmojiEntry {
  /** Canonical uppercase hyphenated code points, e.g. "1F468-200D-1F4BB". */
  id: string;
  glyph: string;
  group: string;
  subgroup: string;
  trName: string;
  trKeywords: string[];
  commonSpelling: {
    text: string;
    /** true only after a person has checked the spelling. */
    reviewed: boolean;
  };
  names: Record<LocaleCode, LocalizedName>;
}

/** One emoji found in the input text. */
export interface Occurrence {
  /** Zero-based position among the emoji in the input. */
  ordinal: number;
  /** EmojiEntry.id, or null when the emoji is not in the dictionary. */
  emojiId: string | null;
  glyph: string;
  /** Half-open range [start, end) in UTF-16 code units, as in String.slice. */
  start: number;
  end: number;
}

/** Pending: the sense inventory is not defined yet. Narrow this once it is. */
export type SenseId = string;

export type MeaningKind = "contextual" | "literal" | "fallback" | "uncertain";

export interface Meaning {
  /** Matches Occurrence.ordinal. */
  ordinal: number;
  sense: SenseId;
  /** Turkish explanation of the meaning in this sentence. */
  gloss: string;
  kind: MeaningKind;
  evidence?: string;
}

export interface ContextFreeScore {
  score: number;
  /** Emoji that had a usable score. */
  covered: number;
  /** All emoji considered. */
  total: number;
}

/** Aggregates only; never individual survey responses. */
export interface SurveyAggregate {
  score: number;
  responseCount: number;
}

/** null means "not measured", which is different from a score of 0. */
export interface IndexBreakdown {
  methodVersion: string;
  contextual: number | null;
  contextFree: ContextFreeScore | null;
  survey: SurveyAggregate | null;
}

export type TranslationEngine = "project" | "gemini";

export interface TranslationResult {
  engine: TranslationEngine;
  version: string;
  /** Turkish text without emoji. */
  plainText: string;
  meanings: Meaning[];
  index: IndexBreakdown;
}

export interface ApiError {
  code: string;
  /** Turkish message that is safe to show to the user. */
  message: string;
}

export interface SourceRecord {
  id: string;
  title: string;
  authors: string[];
  url: string;
  version: string;
  licence: string;
  /** What the project uses this source for. */
  usage: string;
}
