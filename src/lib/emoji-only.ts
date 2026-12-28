import { parseOccurrences } from "./emoji.ts";

/** Four lines take the home server about 4.5 s, and the site waits 7 s. */
export const MAX_WRITTEN_LINES = 4;
/** A single emoji is left to the sense model. */
const MIN_EMOJI = 2;
const MAX_EMOJI = 12;

/** The dictionary ids of a line made of emoji and punctuation only, otherwise null. */
export function emojiOnlyIds(line: string): string[] | null {
  const found = parseOccurrences(line);
  if (found.length < MIN_EMOJI || found.length > MAX_EMOJI) return null;
  let rest = "";
  let end = 0;
  for (const o of found) {
    rest += line.slice(end, o.start);
    end = o.end;
  }
  rest += line.slice(end);
  if (!/^[\s\p{P}\uFE0F]*$/u.test(rest)) return null;
  const ids = found.map((o) => o.emojiId);
  return ids.every((id) => id !== null) ? ids : null;
}
