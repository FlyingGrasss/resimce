import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseOccurrences } from "../src/lib/emoji.ts";
import {
  loadModel,
  predict,
  translateWithProjectModel,
  type ExportedModel,
} from "../src/lib/project-model.ts";

const read = async (path: string) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const model = loadModel((await read("../public/model/resimce-1.json")) as ExportedModel);
const parity: {
  tolerance: number;
  cases: { text: string; ordinal: number; sense: string; probabilities: number[] }[];
} = await read("./fixtures/project-model-parity.json");

test("the browser model gives the same probabilities as the trained Python model", () => {
  assert.ok(parity.cases.length > 10);
  for (const { text, ordinal, probabilities } of parity.cases) {
    const got = predict(model, text).find((p) => p.ordinal === ordinal);
    assert.ok(got, text);
    probabilities.forEach((p, k) =>
      assert.ok(Math.abs(p - got.probabilities[k]!) <= parity.tolerance, `${text} ${k}`),
    );
  }
});

test("a chat gives one emoji-free line per emoji line and one meaning per emoji", () => {
  const text =
    "[19:30, 24.12.2026] Deniz: raporu bitirdik\n[19:31, 24.12.2026] Ekin: süper, çok güldüm 😂😂😂\n\ntamam\niyi ki varsın ❤️ 🎉";
  const { lines, meanings, index } = translateWithProjectModel(model, text);
  assert.deepEqual(lines.map((l) => l.line), [1, 4]);
  assert.deepEqual(meanings.map((m) => m.ordinal), [0, 1, 2, 3, 4]);
  for (const line of lines) {
    assert.equal(parseOccurrences(line.text).length, 0);
    assert.ok(!line.text.includes("24.12.2026"));
  }
  // A run of the same emoji is explained once in the line.
  assert.ok((lines[0]!.text.match(/\(/g) ?? []).length <= 1);
  assert.ok(index.contextual !== null && index.contextual >= 0 && index.contextual <= 100);
});

test("a text of only emoji still gives a line", () => {
  const { lines } = translateWithProjectModel(model, "🫨");
  assert.equal(lines.length, 1);
  assert.notEqual(lines[0]!.text, "");
});
