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
  assert.deepEqual(await response.json(), { predictions: good });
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