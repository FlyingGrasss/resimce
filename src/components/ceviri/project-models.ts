import { createEncoder, decodeLogits, encodeText, type EncoderData } from "@/lib/encoder";
import { linesToRead, type Prediction } from "@/lib/project-model";

export type ModelSize = "large" | "small";

export const MODEL_VERSIONS: Record<ModelSize, string> = {
  large: "resimce-3-buyuk",
  small: "resimce-3-kucuk",
};

type Reader = (line: string) => Promise<Prediction[]>;
let pending: Promise<Reader> | null = null;

async function download(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

/** The small model is downloaded once, on its first use. A failed download can be retried. */
function smallModel(): Promise<Reader> {
  pending ??= (async () => {
    const [ort, data, weights] = await Promise.all([
      import("onnxruntime-web/wasm"),
      download("/model/encoder-3.json").then((r) => r.json() as Promise<EncoderData>),
      download("/model/small-3.onnx").then((r) => r.arrayBuffer()),
    ]);
    ort.env.wasm.wasmPaths = "/ort/";
    ort.env.wasm.numThreads = 1; // More threads need cross-origin isolation headers.
    const encoder = createEncoder(data);
    const session = await ort.InferenceSession.create(new Uint8Array(weights));
    return async (line: string) => {
      const input = encodeText(encoder, line);
      if (!input) return [];
      const dims = [input.ordinals.length, input.width];
      const { logits } = await session.run({
        input_ids: new ort.Tensor("int64", input.inputIds, dims),
        token_type_ids: new ort.Tensor("int64", input.tokenTypeIds, dims),
        attention_mask: new ort.Tensor("int64", input.attentionMask, dims),
      });
      return decodeLogits(encoder, input.ordinals, logits!.data as Float32Array);
    };
  })().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

async function readSmall(text: string): Promise<Prediction[][]> {
  const read = await smallModel();
  const out: Prediction[][] = [];
  for (const line of linesToRead(text)) out.push(await read(line));
  return out;
}

interface LargeAnswer {
  predictions: Prediction[][];
  /** Sentences of the experimental writer for emoji-only lines, null for the others. */
  sentences?: (string | null)[];
}

async function readLarge(text: string): Promise<LargeAnswer> {
  const response = await fetch("/api/ceviri/model", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Large model: ${response.status}`);
  return (await response.json()) as LargeAnswer;
}

export interface Reading extends LargeAnswer {
  used: ModelSize;
}

/** When the home server does not answer, the small model reads the text instead. */
export async function readWith(size: ModelSize, text: string): Promise<Reading> {
  if (size === "large") {
    try {
      return { used: "large", ...(await readLarge(text)) };
    } catch {
      // Falls through to the small model; the panel says so.
    }
  }
  return { used: "small", predictions: await readSmall(text) };
}