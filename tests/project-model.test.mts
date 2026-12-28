import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as ort from "onnxruntime-web";
import { parseOccurrences } from "../src/lib/emoji.ts";
import { createEncoder, decodeLogits, encodeText, type EncoderData } from "../src/lib/encoder.ts";
import { linesToRead, translateWithPredictions, type Prediction } from "../src/lib/project-model.ts";

const file = (path: string) => readFile(new URL(path, import.meta.url));
const json = async (path: string) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));

const encoder = createEncoder((await json("../public/model/encoder-3.json")) as EncoderData);
ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(new Uint8Array(await file("../public/model/small-3.onnx")));
const parity: {
  tolerance: number;
  cases: { text: string; ordinal: number; ids: number[]; probabilities: number[] }[];
} = await json("./fixtures/project-model-parity.json");

async function read(line: string): Promise<Prediction[]> {
  const input = encodeText(encoder, line);
  if (!input) return [];
  const dims = [input.ordinals.length, input.width];
  const { logits } = await session.run({
    input_ids: new ort.Tensor("int64", input.inputIds, dims),
    token_type_ids: new ort.Tensor("int64", input.tokenTypeIds, dims),
    attention_mask: new ort.Tensor("int64", input.attentionMask, dims),
  });
  return decodeLogits(encoder, input.ordinals, logits!.data as Float32Array);
}

test("the text preparation gives the same tokens as the training tokenizer", () => {
  assert.ok(parity.cases.length > 10);
  for (const { text, ordinal, ids } of parity.cases) {
    const input = encodeText(encoder, text)!;
    const row = input.ordinals.indexOf(ordinal);
    const from = row * input.width;
    const length = input.attentionMask.slice(from, from + input.width).filter((n) => n === 1n).length;
    assert.deepEqual([...input.inputIds.slice(from, from + length)].map(Number), ids, text);
  }
});

test("the browser model gives the same probabilities as the exported file in Python", async () => {
  for (const { text, ordinal, probabilities } of parity.cases) {
    const found = (await read(text)).find((p) => p.ordinal === ordinal)!;
    found.probabilities.forEach((p, i) =>
      assert.ok(Math.abs(p - probabilities[i]!) <= parity.tolerance, `${text} ${encoder.classes[i]}: ${p}, ${probabilities[i]}`),
    );
  }
});

test("the small model reads the sentences that the old model got wrong", async () => {
  assert.equal((await read("Gülmekten öldüm 😭"))[0]!.sense, "mizah");
  assert.equal((await read("Yine geç kaldın, bravo 👏"))[0]!.sense, "alay");
  assert.equal((await read("Tebrikler 👏"))[0]!.sense, "kutlama");
  assert.equal((await read("asdfgh 🙃"))[0]!.sense, "belirsiz");
});

test("the small model's answer keeps the words that emojis replace", async () => {
  const text = "Bu akşam 🍕 yiyip 🎬 izleyelim mi?";
  const { lines } = translateWithPredictions(text, [await read(text)], "test");
  assert.equal(lines[0]!.text, "Bu akşam (pizza) yiyip (film) izleyelim mi?");
});

test("a chat gives one emoji-free line per emoji line and one meaning per emoji", async () => {
  const text =
    "[19:30, 24.12.2026] Deniz: raporu bitirdik\n[19:31, 24.12.2026] Ekin: süper, çok güldüm 😂😂😂\n\ntamam\niyi ki varsın ❤️ 🎉";
  const predictions = await Promise.all(linesToRead(text).map(read));
  const { lines, meanings } = translateWithPredictions(text, predictions);
  assert.equal(lines.length, 2);
  for (const line of lines) assert.equal(parseOccurrences(line.text).length, 0);
  assert.equal(meanings.length, parseOccurrences(text).length);
});