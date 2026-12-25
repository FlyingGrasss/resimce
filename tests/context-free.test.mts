import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { agreementScore } from "../scripts/emoji/context-free.mts";
import { contextFreeScore, emojiScore } from "../src/lib/context-free.ts";
import { parseOccurrences } from "../src/lib/emoji.ts";

const raw: Record<string, [number, number]> = JSON.parse(
  await readFile(new URL("../src/generated/emoji-context-free.json", import.meta.url), "utf8"),
);

test("the score is the share of the most common word", () => {
  assert.equal(agreementScore(["Dog", "dog ", "dogs", "cat"]), 75);
  assert.equal(agreementScore(["party", "parties", "run", "running", "runs"]), 60);
  assert.equal(agreementScore(["a", "b", "c", "d"]), 25);
});

test("an inflected form counts as its base only when the base was given", () => {
  assert.equal(agreementScore(["surprised", "surprise"]), 100);
  assert.equal(agreementScore(["surprised", "surprising"]), 50);
  assert.equal(agreementScore(["glass", "king", "red"]), 33);
});

test("the committed file holds only a score and an answer count per dictionary id", () => {
  const entries = Object.entries(raw);
  assert.equal(entries.length, 1319);
  for (const [id, value] of entries) {
    const glyph = String.fromCodePoint(...id.split("-").map((cp) => Number.parseInt(cp, 16)));
    assert.equal(parseOccurrences(glyph)[0]?.emojiId, id);
    assert.equal(value.length, 2);
    assert.ok(value[0] > 0 && value[0] <= 100 && value[1] >= 20, id);
  }
});

test("skin tone and gender variants use the base form and say so", () => {
  const shrug = emojiScore("1F937")!;
  assert.equal(shrug.fromBase, false);
  for (const text of ["🤷🏽", "🤷‍♀️", "🤷🏽‍♂️"]) {
    const [found] = parseOccurrences(text);
    assert.deepEqual(emojiScore(found!.emojiId), { ...shrug, fromBase: true }, text);
  }
  // A woman and a neutral astronaut are different signs in the data.
  assert.equal(emojiScore("1F9D1-200D-1F680"), null);
});

test("the mean covers only emoji with data, and no data is never 0", () => {
  const party = raw["1F389"]![0];
  const pizza = raw["1F355"]![0];
  const mixed = contextFreeScore(parseOccurrences("🎉🎉🍕🇹🇷"));
  assert.equal(mixed.score, (2 * party + pizza) / 3);
  assert.deepEqual([mixed.covered, mixed.total], [3, 4]);
  assert.equal(mixed.items[3], null);

  const none = contextFreeScore(parseOccurrences("🇹🇷"));
  assert.deepEqual(none, { score: null, covered: 0, total: 1, items: [null] });
});
