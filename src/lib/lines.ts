import type { Occurrence } from "./contracts.ts";

const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/g;

/**
 * Invisible direction marks and zero-width spaces, which WhatsApp adds to
 * copied chats.
 */
const HIDDEN_MARK = /[\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

export const removeHiddenMarks = (text: string) => text.replace(HIDDEN_MARK, "");

/** "[10:15, 12.03.2026] Ad: " or "12.03.2026 10:15 - Ad: ", before a message. */
const CHAT_PREFIX =
  /^(?:\[[^\]]{0,30}\d{1,2}[:.]\d{2}[^\]]{0,30}\]\s?|\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s\d{1,2}[:.]\d{2}(?::\d{2})?(?:\s?[AP]M)?\s-\s)[^:]{1,80}:\s+(?=\S)/iu;

export interface EmojiLine {
  /** Zero-based index among all lines of the text. */
  line: number;
  /** Time and sender of a chat message as written, or "". Never translated. */
  prefix: string;
  /** The rest of the line, without WhatsApp's hidden marks. */
  body: string;
}

/** Every line that contains an emoji, in order. */
export function emojiLines(text: string, occurrences: Occurrence[]): EmojiLine[] {
  const found: EmojiLine[] = [];
  let next = 0;
  let line = 0;
  let start = 0;
  const add = (end: number) => {
    const first = next;
    while (next < occurrences.length && occurrences[next]!.start < end) next += 1;
    if (next > first) {
      const visible = removeHiddenMarks(text.slice(start, end));
      const prefix = CHAT_PREFIX.exec(visible)?.[0] ?? "";
      found.push({
        line,
        prefix: prefix.trimEnd(),
        body: visible.slice(prefix.length).trim(),
      });
    }
    line += 1;
  };
  for (const match of text.matchAll(LINE_BREAK)) {
    add(match.index);
    start = match.index + match[0].length;
  }
  add(text.length);
  return found;
}

export const hasChatPrefix = (text: string) => CHAT_PREFIX.test(text);

export const isMultiline = (text: string) => text.search(LINE_BREAK) !== -1;
