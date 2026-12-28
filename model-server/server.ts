/**
 * The large model of the project, for the home server. The site's
 * /api/ceviri/model route is the only caller. Texts are neither logged nor stored.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { InferenceSession, Tensor } from "onnxruntime-node";
import { createEncoder, decodeLogits, encodeText } from "../src/lib/encoder.ts";

const folder = process.env.MODEL_DIR ?? "/model";
const secret = process.env.MODEL_SERVER_SECRET ?? "";
if (secret.length < 32) throw new Error("MODEL_SERVER_SECRET must have at least 32 characters.");
const MAX_BYTES = 64_000;
const MAX_LINES = 100;
const MAX_ROWS = 100;
const MAX_WAITING = 8;
const MAX_WRITING = 4;
const writer = process.env.WRITER_URL ?? "http://writer:8096";
const BATCH = 8;

const encoder = createEncoder(JSON.parse(readFileSync(`${folder}/encoder.json`, "utf8")));
const session = await InferenceSession.create(`${folder}/large.onnx`, { intraOpNumThreads: 2 });

const digest = (value: string) => createHash("sha256").update(value).digest();
const allowed = (header: string | undefined) => timingSafeEqual(digest(header ?? ""), digest(`Bearer ${secret}`));

async function predictLine(text: string) {
  const input = encodeText(encoder, text);
  if (!input) return [];
  const { ordinals, width } = input;
  const out = [];
  // Small batches keep the memory low for a line with many emoji.
  for (let at = 0; at < ordinals.length; at += BATCH) {
    const part = ordinals.slice(at, at + BATCH);
    const tensor = (all: BigInt64Array) =>
      new Tensor("int64", all.slice(at * width, (at + part.length) * width), [part.length, width]);
    const { logits } = await session.run({
      input_ids: tensor(input.inputIds),
      token_type_ids: tensor(input.tokenTypeIds),
      attention_mask: tensor(input.attentionMask),
    });
    out.push(...decodeLogits(encoder, part, logits!.data as Float32Array));
  }
  return out;
}

function readLines(body: string): string[] | null {
  try {
    const { lines } = JSON.parse(body) as { lines?: unknown };
    const valid =
      Array.isArray(lines) && lines.length > 0 && lines.length <= MAX_LINES && lines.every((l) => typeof l === "string");
    return valid ? (lines as string[]) : null;
  } catch {
    return null;
  }
}

/** Passes the request to the experimental writer, which has no public port and checks the content itself. */
async function write(body: Buffer): Promise<{ status: number; value: object }> {
  try {
    const answer = await fetch(`${writer}/yaz`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(9_000),
    });
    return { status: answer.status, value: (await answer.json()) as object };
  } catch {
    return { status: 503, value: { code: "writer_unavailable" } };
  }
}

let writing = 0;
let waiting = 0;
let queue: Promise<unknown> = Promise.resolve();

const server = createServer(async (request, response) => {
  const send = (status: number, value: object) => {
    response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify(value));
  };
  try {
    if (request.url === "/saglik" && request.method === "GET") return send(200, { ok: true });
    const known = request.url === "/tahmin" || request.url === "/yaz";
    if (!known || request.method !== "POST") return send(404, { code: "not_found" });
    if (!allowed(request.headers.authorization)) return send(401, { code: "unauthorized" });
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += (chunk as Buffer).length;
      if (size > MAX_BYTES) return send(413, { code: "too_large" });
      chunks.push(chunk as Buffer);
    }
    if (request.url === "/yaz") {
      if (writing >= MAX_WRITING) return send(503, { code: "busy" });
      writing += 1;
      const answer = await write(Buffer.concat(chunks)).finally(() => (writing -= 1));
      return send(answer.status, answer.value);
    }
    const lines = readLines(Buffer.concat(chunks).toString("utf8"));
    if (!lines) return send(400, { code: "invalid" });
    if (waiting >= MAX_WAITING) return send(503, { code: "busy" });
    waiting += 1;
    // One request at a time: parallel runs would only slow each other down.
    const work = queue.then(async () => {
      const out = [];
      let rows = 0;
      for (const line of lines) {
        const found = await predictLine(line);
        rows += found.length;
        if (rows > MAX_ROWS) return null;
        out.push(found);
      }
      return out;
    });
    queue = work.catch(() => {});
    const predictions = await work.finally(() => (waiting -= 1));
    return predictions ? send(200, { predictions }) : send(400, { code: "invalid" });
  } catch (error) {
    console.error(error instanceof Error ? error.name : "error");
    if (!response.headersSent) send(500, { code: "internal" });
  }
});
server.requestTimeout = 15_000;
server.listen(Number(process.env.PORT ?? 8095), () => console.log("ready"));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
