import assert from "node:assert/strict";
import { test } from "node:test";
import { createModelHandler, type ModelHandlerDeps } from "../src/lib/server/large-model.ts";

const open = { check: async () => ({ allowed: true }) as const };
const good = [[{ ordinal: 0, sense: "mizah", probabilities: [0.9, 0.1] }]];

function setup(over: Partial<ModelHandlerDeps> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const handle = createModelHandler({
    clientLimiter: open,
    globalLimiter: open,
    getServer: () => ({ url: "https://model.example/", secret: "gizli" }),
    trustedIpHeader: undefined,
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init! });
      return Response.json({ predictions: good });
    },
    ...over,
  });
  const post = (body: unknown) =>
    handle(
      new Request("https://site.example/api/ceviri/model", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  return { post, calls };
}

test("a valid text goes to the model server with the secret and comes back as predictions", async () => {
  const { post, calls } = setup();
  const response = await post({ text: "Gülmekten öldüm 😭" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { predictions: good, sentences: [null] });
  assert.equal(calls.length, 1, "a text with words does not go to the writer");
  assert.equal(calls[0]!.url, "https://model.example/tahmin");
  assert.equal(new Headers(calls[0]!.init.headers).get("authorization"), "Bearer gizli");
  assert.deepEqual(JSON.parse(String(calls[0]!.init.body)), { lines: ["Gülmekten öldüm 😭"] });
});

test("invalid texts never reach the model server", async () => {
  const { post, calls } = setup();
  for (const text of ["resimce yok", "", 5, "😂".repeat(101), `${"a".repeat(5000)}😂`]) {
    assert.equal((await post({ text })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test("an unreachable, broken or unconfigured server gives 503 without details", async () => {
  const text = "Tamam 👍";
  const cases: Partial<ModelHandlerDeps>[] = [
    { fetch: async () => Promise.reject(new Error("10.0.0.1 refused")) },
    { fetch: async () => new Response("x", { status: 500 }) },
    { fetch: async () => new Response("<html>") },
    { fetch: async () => Response.json({ predictions: [] }) },
    { fetch: async () => Response.json({ predictions: [[{ ordinal: 0, sense: 1, probabilities: [] }]] }) },
    { getServer: () => ({}) },
  ];
  for (const over of cases) {
    const response = await setup(over).post({ text });
    assert.equal(response.status, 503);
    assert.equal(((await response.json()) as { code: string }).code, "MODEL_UNAVAILABLE");
  }
});

test("the shared limit answers 429 with Retry-After", async () => {
  const { post, calls } = setup({ globalLimiter: { check: async () => ({ allowed: false, retryAfterSeconds: 7 }) } });
  const response = await post({ text: "Tamam 👍" });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "7");
  assert.equal(calls.length, 0);
});

/** Answers /tahmin with one empty prediction list per line and /yaz with `written`. */
function withWriter(written: (init: RequestInit) => Promise<Response>, over: Partial<ModelHandlerDeps> = {}) {
  const asked: unknown[] = [];
  const { post } = setup({
    fetch: async (url, init) => {
      if (String(url).endsWith("/yaz")) {
        asked.push(JSON.parse(String(init!.body)));
        return written(init!);
      }
      const { lines } = JSON.parse(String(init!.body)) as { lines: string[] };
      return Response.json({ predictions: lines.map(() => []) });
    },
    ...over,
  });
  return { post, asked };
}

test("only emoji-only lines go to the writer, as dictionary ids", async () => {
  const { post, asked } = withWriter(async () => Response.json({ sentences: ["Pizza yiyip film izledik."] }));
  const response = await post({ text: "Merhaba 👋\n🍕 🎬!\n😂" });
  assert.deepEqual(asked, [{ messages: [["1F355", "1F3AC"]] }]);
  const { sentences } = (await response.json()) as { sentences: unknown };
  assert.deepEqual(sentences, [null, "Pizza yiyip film izledik.", null]);
});

test("a broken, slow or odd writer never costs the main answer", async () => {
  const cases: ((init: RequestInit) => Promise<Response>)[] = [
    async () => Promise.reject(new Error("refused")),
    async () => new Response("x", { status: 503 }),
    async () => Response.json({ sentences: [] }),
    async () => Response.json({ sentences: ["Pizza 🍕"] }),
    async () => Response.json({ sentences: ["a\u202Eb"] }),
    async () => Response.json({ sentences: [7] }),
    (init) =>
      new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
  ];
  for (const written of cases) {
    const response = await withWriter(written, { writerTimeoutMs: 30 }).post({ text: "🍕🎬" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { predictions: [[]], sentences: [null] });
  }
});