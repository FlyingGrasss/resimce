import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { EmojiEntry } from "../src/lib/contracts.ts";
import { parseOccurrences } from "../src/lib/emoji.ts";
import { buildSearchIndex, searchEmoji } from "../src/lib/search.ts";

const read = async (name: string) =>
  JSON.parse(await readFile(new URL(`../src/generated/${name}`, import.meta.url), "utf8"));
const entries: EmojiEntry[] = await read("emoji.json");
const manifest = await read("emoji-manifest.json");
const index = buildSearchIndex(entries);

const ids = (text: string) => parseOccurrences(text).map((o) => o.emojiId);
const names = (query: string, group?: string) => searchEmoji(index, query, group).map((e) => e.trName);

test("dataset has every Unicode 17.0 sequence once, with a Turkish name", () => {
  assert.equal(entries.filter((e) => e.group !== "Component").length, 3944);
  assert.equal(entries.filter((e) => e.group === "Component").length, 9);
  assert.equal(new Set(entries.map((e) => e.id)).size, 3953);
  assert.ok(entries.every((e) => e.trName.trim() !== ""));
  assert.ok(entries.every((e) => !e.commonSpelling.reviewed && e.commonSpelling.text === e.trName));
});

test("missing names stay null and match the manifest", () => {
  for (const locale of ["az", "uz", "tk", "kk", "ky", "ba", "cv", "ug"] as const) {
    const named = entries.filter((e) => e.names[locale].text !== null);
    assert.equal(named.length, manifest.coverage[locale], locale);
    assert.ok(named.every((e) => e.names[locale].text!.trim() !== ""), locale);
  }
  const missing = entries.filter((e) => e.names.ug.text === null);
  assert.equal(missing.length, 3953 - 2804);
  assert.ok(missing.every((e) => e.names.ug.script === "Arab"));
});

test("every sequence is one occurrence, with or without VS16", () => {
  for (const { id, glyph } of entries) {
    const bare = glyph.replaceAll("\uFE0F", "");
    // ©, ® and ™ are the only ones that need VS16; see the next test.
    for (const form of new Set(/^[©®™]$/u.test(bare) ? [glyph] : [glyph, bare])) {
      assert.deepEqual(
        parseOccurrences(`a${form}b`),
        [{ ordinal: 0, emojiId: id, glyph: form, start: 1, end: 1 + form.length }],
        id,
      );
    }
  }
});

test("©, ® and ™ are emoji only with VS16, also when joined", () => {
  assert.deepEqual(ids("© ® ™ ©\uFE0E"), []);
  assert.deepEqual(ids("©\uFE0F®\uFE0F™\uFE0F"), ["00A9-FE0F", "00AE-FE0F", "2122-FE0F"]);
  assert.deepEqual(ids("😀\u200D©"), ["1F600"]);
  assert.deepEqual(ids("©\u200D😀"), ["1F600"]);
  assert.deepEqual(ids("😀\u200D©\uFE0F"), [null]);
});

test("VS15 turns only its own pictograph into text", () => {
  assert.deepEqual(ids("😀\uFE0E"), []);
  assert.deepEqual(ids("😀\u200D❤\uFE0E"), ["1F600"]);
  assert.deepEqual(ids("❤\uFE0E\u200D😀"), ["1F600"]);
  assert.deepEqual(ids("👨\u200D💻\u200D❤\uFE0E"), ["1F468-200D-1F4BB"]);
});

test("adjacent sequences split at the right UTF-16 offsets", () => {
  const text = "Işık 👨‍💻👍🏽🇹🇷🇦🇿🏴󠁧󠁢󠁥󠁮󠁧󠁿❤!";
  const found = parseOccurrences(text);
  assert.deepEqual(
    found.map((o) => o.emojiId),
    [
      "1F468-200D-1F4BB",
      "1F44D-1F3FD",
      "1F1F9-1F1F7",
      "1F1E6-1F1FF",
      "1F3F4-E0067-E0062-E0065-E006E-E0067-E007F",
      "2764-FE0F",
    ],
  );
  assert.deepEqual(found.map((o) => o.ordinal), [0, 1, 2, 3, 4, 5]);
  assert.ok(found.every((o) => text.slice(o.start, o.end) === o.glyph));
  assert.equal(found[0]!.start, 5);
  assert.equal(found.at(-1)!.end, text.length - 1);
});

test("keycaps are emoji; plain digits, # and * are not", () => {
  assert.deepEqual(ids("0123456789 #etiket * 1\uFE0F"), []);
  assert.deepEqual(ids("12\uFE0F\u20E3 #\u20E3"), ["0032-FE0F-20E3", "0023-FE0F-20E3"]);
});

test("unknown emoji give null; text symbols give nothing", () => {
  assert.deepEqual(ids("😀\u200D🚗"), [null]);
  assert.deepEqual(ids("🇽🇽"), [null]);
  assert.deepEqual(ids("★ ❤\uFE0E ğüşiöç"), []);
});

test("search follows Turkish casing", () => {
  assert.deepEqual(names("SIRITAN YÜZ"), names("sırıtan yüz"));
  assert.equal(names("SIRITAN YÜZ")[0], "sırıtan yüz");
  assert.ok(!names("SIRITAN YÜZ").includes("siritan yüz"));
  assert.ok(names("İTALYA").some((n) => n.includes("İtalya")));
  assert.equal(names("ıtalya").length, 0);
});

test("search finds pasted emoji, other languages and respects the category", () => {
  assert.deepEqual(searchEmoji(index, "❤").map((e) => e.id), ["2764-FE0F"]);
  assert.deepEqual(searchEmoji(index, "©").map((e) => e.id), ["00A9-FE0F"]);
  assert.deepEqual(searchEmoji(index, "😀\u200D🚗"), []);
  assert.equal(searchEmoji(index, "gülən üz")[0]?.id, "1F600");
  assert.equal(searchEmoji(index, "چىشلىق كۈلگەن چىراي")[0]?.id, "1F600");
  const flags = searchEmoji(index, "", "Flags");
  assert.ok(flags.length > 200 && flags.every((e) => e.group === "Flags"));
  assert.deepEqual(names("sırıtan yüz", "Flags"), []);
});
