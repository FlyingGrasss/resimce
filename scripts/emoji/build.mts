/**
 * Builds the emoji dictionary from pinned Unicode and CLDR files.
 * Run: node scripts/emoji/build.mts
 * Downloads go to data/raw (git-ignored) and are treated as data only.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { EmojiEntry, LocaleCode, ScriptCode } from "../../src/lib/contracts.ts";

const RAW = new URL("../../data/raw/", import.meta.url);
const OUT = new URL("../../src/generated/", import.meta.url);

const EMOJI_VERSION = "17.0";
const CLDR_VERSION = "49.1.0";
const EXPECTED = { fullyQualified: 3944, components: 9 };
const CLDR = `https://raw.githubusercontent.com/unicode-org/cldr-json/${CLDR_VERSION}/cldr-json`;

const SCRIPTS: Record<LocaleCode, ScriptCode> = {
  az: "Latn",
  uz: "Latn",
  tk: "Latn",
  kk: "Cyrl",
  ky: "Cyrl",
  ba: "Cyrl",
  cv: "Cyrl",
  ug: "Arab",
};
const LOCALES = Object.keys(SCRIPTS) as LocaleCode[];

/** Common Turkic Alphabet, 34 letters. */
const COMMON_ALPHABET = new Set("abcçdeəfgğhxıijkqlmnñoöprsştuüvwyz");
/** Teacher-reviewed spellings by emoji id. Empty until a review happens. */
const REVIEWED_SPELLINGS: Record<string, string> = {};

interface Annotation {
  default?: string[];
  tts?: string[];
}
interface SourceFile {
  file: string;
  url: string;
  sha256: string;
}

const manifestUrl = new URL("emoji-manifest.json", OUT);
const knownHashes = new Map<string, string>(
  existsSync(manifestUrl)
    ? (JSON.parse(await readFile(manifestUrl, "utf8")).sources as SourceFile[]).map((s) => [s.file, s.sha256])
    : [],
);
const sources: SourceFile[] = [];

async function load(file: string, url: string): Promise<string> {
  const path = new URL(file, RAW);
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = await readFile(path);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const known = knownHashes.get(file);
  if (known && known !== sha256) throw new Error(`${file} does not match the hash in the manifest`);
  sources.push({ file, url, sha256 });
  return bytes.toString("utf8");
}

const stripVs16 = (text: string) => text.replaceAll("\uFE0F", "");

async function loadNames(locale: string): Promise<Map<string, Annotation>> {
  const names = new Map<string, Annotation>();
  const parts = [
    ["annotations", "cldr-annotations-full/annotations"],
    ["annotationsDerived", "cldr-annotations-derived-full/annotationsDerived"],
  ] as const;
  for (const [key, folder] of parts) {
    const suffix = key === "annotations" ? "annotations" : "derived";
    const json = JSON.parse(await load(`${locale}-${suffix}.json`, `${CLDR}/${folder}/${locale}/annotations.json`));
    for (const [glyph, value] of Object.entries(json[key].annotations as Record<string, Annotation>)) {
      const lookup = stripVs16(glyph);
      names.set(lookup, { ...value, ...names.get(lookup) });
    }
  }
  return names;
}

await mkdir(RAW, { recursive: true });
await mkdir(OUT, { recursive: true });

const testData = await load("emoji-test.txt", `https://unicode.org/Public/${EMOJI_VERSION}.0/emoji/emoji-test.txt`);
const licence = await load("UNICODE-LICENSE.txt", "https://www.unicode.org/license.txt");
const turkish = await loadNames("tr");
const localized = new Map<LocaleCode, Map<string, Annotation>>();
for (const locale of LOCALES) localized.set(locale, await loadNames(locale));

const entries: EmojiEntry[] = [];
const counts = { fullyQualified: 0, components: 0 };
const missingTurkish: string[] = [];
const outsideAlphabet: string[] = [];
let group = "";
let subgroup = "";

for (const line of testData.split(/\r?\n/)) {
  const heading = /^# (group|subgroup): (.+)$/.exec(line);
  if (heading) {
    if (heading[1] === "group") group = heading[2]!;
    else subgroup = heading[2]!;
    continue;
  }
  const row = /^([0-9A-F ]+?)\s*; (fully-qualified|component)\s/.exec(line);
  if (!row) continue;

  counts[row[2] === "component" ? "components" : "fullyQualified"]++;
  const codePoints = row[1]!.split(" ");
  const id = codePoints.join("-");
  const glyph = String.fromCodePoint(...codePoints.map((cp) => Number.parseInt(cp, 16)));
  const lookup = stripVs16(glyph);
  const tr = turkish.get(lookup);
  const trName = tr?.tts?.[0];
  if (!trName) {
    missingTurkish.push(id);
    continue;
  }
  const spelling = REVIEWED_SPELLINGS[id];
  const text = spelling ?? trName;
  if ([...text.toLocaleLowerCase("tr")].some((c) => /\p{L}/u.test(c) && !COMMON_ALPHABET.has(c))) outsideAlphabet.push(id);

  entries.push({
    id,
    glyph,
    group,
    subgroup,
    trName,
    trKeywords: (tr.default ?? []).filter((keyword) => keyword !== trName),
    commonSpelling: { text, reviewed: spelling !== undefined },
    names: Object.fromEntries(
      LOCALES.map((locale) => [
        locale,
        { text: localized.get(locale)!.get(lookup)?.tts?.[0] ?? null, script: SCRIPTS[locale] },
      ]),
    ) as EmojiEntry["names"],
  });
}

if (counts.fullyQualified !== EXPECTED.fullyQualified || counts.components !== EXPECTED.components)
  throw new Error(`Unexpected counts: ${JSON.stringify(counts)}`);
if (missingTurkish.length) throw new Error(`No Turkish name for ${missingTurkish.length}: ${missingTurkish.join(" ")}`);

const manifest = {
  emojiVersion: EMOJI_VERSION,
  cldrVersion: CLDR_VERSION,
  licence: "Unicode-3.0 (UNICODE-LICENSE.txt)",
  counts: { ...counts, total: entries.length },
  coverage: {
    tr: entries.length,
    ...Object.fromEntries(LOCALES.map((l) => [l, entries.filter((e) => e.names[l].text !== null).length])),
  },
  noData: ["tt", "sah"],
  commonSpelling: {
    reviewed: entries.filter((e) => e.commonSpelling.reviewed).length,
    /** Names holding a letter that is not in the 34-letter alphabet, left unchanged for review. */
    outsideAlphabet,
  },
  sources,
};

await writeFile(new URL("emoji.json", OUT), `${JSON.stringify(entries)}\n`);
// Ids only, so the parser does not pull the whole dictionary into a bundle.
await writeFile(new URL("emoji-sequences.json", OUT), `${JSON.stringify(entries.map((e) => e.id).join(" "))}\n`);
await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`);
await writeFile(new URL("UNICODE-LICENSE.txt", OUT), licence);
console.log({ counts, coverage: manifest.coverage, outsideAlphabet: outsideAlphabet.length });
