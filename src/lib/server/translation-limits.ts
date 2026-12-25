/**
 * Limits shared by the translation API and its form. Constants and arithmetic
 * only, so the browser bundle can import this file safely.
 */

export const MAX_CODE_POINTS = 5_000;
export const MAX_EMOJI = 100;
/** Up to this many emoji get 2-3 sentences each; more get one sentence each. */
export const MAX_DETAILED_EMOJI = 30;

const SHORT_ATTEMPT_MS = 8_000;
const SHORT_TOTAL_MS = 18_000;
const LONG_ATTEMPT_MS = 30_000;
/** Leaves room under the route's maxDuration of 60 s. */
const LONG_TOTAL_MS = 55_000;

/** Output of one explained emoji, in characters, JSON included. */
const DETAILED_WORK = 450;
const BRIEF_WORK = 200;
const SHORT_WORK = 400 + 3 * DETAILED_WORK;
const LONG_WORK = MAX_CODE_POINTS + MAX_EMOJI * BRIEF_WORK;

/** Short inputs fail over quickly; longer ones get time to be written out. */
export function translationTimeouts(codePoints: number, emojiCount: number) {
  const work =
    codePoints +
    Math.max(
      Math.min(emojiCount, MAX_DETAILED_EMOJI) * DETAILED_WORK,
      emojiCount * BRIEF_WORK,
    );
  const scale = Math.min(
    Math.max(0, (work - SHORT_WORK) / (LONG_WORK - SHORT_WORK)),
    1,
  );
  const between = (short: number, long: number) =>
    Math.round(short + (long - short) * scale);
  return {
    /** Cap for an attempt that can still be followed by another one. */
    attemptMs: between(SHORT_ATTEMPT_MS, LONG_ATTEMPT_MS),
    totalMs: between(SHORT_TOTAL_MS, LONG_TOTAL_MS),
  };
}
