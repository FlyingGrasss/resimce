import assert from "node:assert/strict";
import { test } from "node:test";
import { contextFreeScore } from "../src/lib/context-free.ts";
import { parseOccurrences } from "../src/lib/emoji.ts";
import {
  createGeminiHandler,
  MAX_BODY_BYTES,
  MAX_GLOSS_LENGTH,
  type GeminiHandlerDeps,
  type GeminiLogEntry,
} from "../src/lib/server/gemini.ts";
import { emojiLines } from "../src/lib/lines.ts";
import { createMemoryRateLimiter } from "../src/lib/server/rate-limit.ts";
import { translationTimeouts } from "../src/lib/server/translation-limits.ts";

const KEY = "test-secret-key-123";
const SENTENCE = "Sınavı geçtim 🎉 çok mutluyum 😭";
const FIRST = "gemini-3.5-flash-lite";
const SECOND = "gemini-3.1-flash-lite";

const GOOD = {
  lines: [{ line: 0, text: "Sınavı geçtim, kutluyorum; mutluluktan ağlıyorum." }],
  meanings: [
    { ordinal: 0, sense: "kutlama", gloss: "Başarıyı kutluyor.", kind: "contextual" },
    { ordinal: 1, sense: "ağlama", gloss: "Yoğun duyguyu anlatıyor.", kind: "uncertain" },
  ],
};

const upstream = (output: unknown, finishReason = "STOP") =>
  Response.json({
    candidates: [
      {
        finishReason,
        content: {
          parts: [
            { text: typeof output === "string" ? output : JSON.stringify(output) },
          ],
        },
      },
    ],
  });

type Reply = (init: RequestInit) => Response | Promise<Response>;

const hang: Reply = (init) =>
  new Promise((_, reject) => {
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
  });

function setup(replies: Reply[], overrides: Partial<GeminiHandlerDeps> = {}) {
  const calls: { model: string; url: string; init: RequestInit }[] = [];
  const logs: GeminiLogEntry[] = [];
  const handle = createGeminiHandler({
    parseOccurrences,
    trustedIpHeader: "x-real-ip",
    clientLimiter: createMemoryRateLimiter({ limit: 100, windowMs: 60_000 }),
    globalLimiter: createMemoryRateLimiter({ limit: 100, windowMs: 60_000 }),
    getApiKey: () => KEY,
    log: (entry) => logs.push(entry),
    fetch: async (input, init) => {
      const url = String(input);
      const reply = replies[calls.length];
      calls.push({ model: /models\/([^:]+):/.exec(url)![1]!, url, init: init! });
      assert.ok(reply, "unexpected upstream call");
      return reply(init!);
    },
    ...overrides,
  });
  return { handle, calls, logs, models: () => calls.map((call) => call.model) };
}

function post(body: unknown, init: RequestInit = {}): Request {
  return new Request("http://localhost/api/ceviri/gemini", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "192.0.2.1" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}

async function assertError(response: Response, status: number, code: string) {
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(response.status, status);
  assert.deepEqual(Object.keys(body).sort(), ["code", "message"]);
  assert.equal(body.code, code);
  assert.equal(response.headers.get("cache-control"), "no-store");
}

test("success returns the contract result and keeps the sentence as data", async () => {
  const { handle, calls } = setup([() => upstream(GOOD)]);
  const response = await handle(post({ text: SENTENCE }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    engine: "gemini",
    version: FIRST,
    ...GOOD,
    index: {
      methodVersion: "gemini-contextual-2",
      contextual: 50,
      contextFree: contextFreeScore(parseOccurrences(SENTENCE)),
      survey: null,
    },
  });

  const { url, init } = calls[0]!;
  assert.equal(new Headers(init.headers).get("x-goog-api-key"), KEY);
  assert.ok(!url.includes(KEY) && !String(init.body).includes(KEY));
  const sent = JSON.parse(String(init.body));
  assert.ok(!JSON.stringify(sent.systemInstruction).includes(SENTENCE));
  assert.equal(JSON.parse(sent.contents[0].parts[0].text).text, SENTENCE);
});

test("429 moves to the second model and cools the first one down", async () => {
  const { handle, models } = setup([
    () => new Response(null, { status: 429 }),
    () => upstream(GOOD),
    () => upstream(GOOD),
  ]);
  const first = await handle(post({ text: SENTENCE }));
  assert.equal(((await first.json()) as { version: string }).version, SECOND);
  assert.equal((await handle(post({ text: SENTENCE }))).status, 200);
  assert.deepEqual(models(), [FIRST, SECOND, SECOND]);
});

test("429 on both models returns Retry-After and stops calling upstream", async () => {
  const limited = (seconds: string) => () =>
    new Response(null, { status: 429, headers: { "retry-after": seconds } });
  const { handle, calls } = setup([limited("20"), limited("9")]);
  const response = await handle(post({ text: SENTENCE }));
  assert.equal(response.headers.get("retry-after"), "9");
  await assertError(response, 503, "GEMINI_BUSY");
  await assertError(await handle(post({ text: SENTENCE })), 503, "GEMINI_BUSY");
  assert.equal(calls.length, 2);
});

test("400 is not retried", async () => {
  const { handle, calls } = setup([
    () => Response.json({ error: { message: `bad ${KEY}` } }, { status: 400 }),
  ]);
  await assertError(await handle(post({ text: SENTENCE })), 502, "GEMINI_REJECTED");
  assert.equal(calls.length, 1);
});

test("a 429 with Retry-After releases the unread body", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  const { handle } = setup([
    () => new Response(body, { status: 429, headers: { "retry-after": "9" } }),
    () => upstream(GOOD),
  ]);
  assert.equal((await handle(post({ text: SENTENCE }))).status, 200);
  assert.ok(cancelled);
});

test("the last attempt may outlast the per-attempt cap", async () => {
  // Rejects if the handler aborts before the slow answer is ready.
  const slow: Reply = (init) =>
    Promise.race([
      hang(init) as Promise<Response>,
      new Promise<Response>((resolve) => setTimeout(() => resolve(upstream(GOOD)), 100)),
    ]);
  const unavailable: Reply = () => new Response(null, { status: 503 });
  for (const first of [unavailable, hang]) {
    const { handle, models } = setup([first, slow], { attemptTimeoutMs: 15 });
    assert.equal((await handle(post({ text: SENTENCE }))).status, 200);
    assert.deepEqual(models(), [FIRST, SECOND]);
  }
});

test("an attempt timeout tries the second model, then returns 504", async () => {
  const { handle, models } = setup([hang, hang], {
    attemptTimeoutMs: 15,
    totalTimeoutMs: 150,
  });
  await assertError(await handle(post({ text: SENTENCE })), 504, "GEMINI_TIMEOUT");
  assert.deepEqual(models(), [FIRST, SECOND]);
});

test("the total deadline ends the request without a second attempt", async () => {
  const { handle, calls } = setup([hang], { totalTimeoutMs: 15 });
  await assertError(await handle(post({ text: SENTENCE })), 504, "GEMINI_TIMEOUT");
  assert.equal(calls.length, 1);
});

test("a client abort cancels upstream without a second attempt", async () => {
  const client = new AbortController();
  const { handle, calls } = setup([
    (init) => {
      queueMicrotask(() => client.abort());
      return hang(init);
    },
  ]);
  const response = await handle(post({ text: SENTENCE }, { signal: client.signal }));
  await assertError(response, 499, "ABORTED");
  assert.equal(calls.length, 1);
});

const [one, two] = GOOD.meanings;
const saying = (...texts: string[]) => ({
  ...GOOD,
  lines: texts.map((text, line) => ({ line, text })),
});
const invalidOutputs: Record<string, unknown> = {
  "malformed JSON": "{not json",
  "count mismatch": { ...GOOD, meanings: [one] },
  "wrong order": { ...GOOD, meanings: [two, one] },
  "empty gloss": { ...GOOD, meanings: [one, { ...two, gloss: " " }] },
  "unknown kind": { ...GOOD, meanings: [one, { ...two, kind: "other" }] },
  "emoji in a line": saying("Sınavı geçtim 🎉"),
  "unqualified emoji in a line": saying("Seni seviyorum ❤"),
  "© with VS16 in a line": saying("Telif ©\uFE0F"),
  "no lines": { ...GOOD, lines: [] },
  "an extra line": saying("Sınavı geçtim", "Çok mutluyum"),
  "wrong line index": { ...GOOD, lines: [{ line: 1, text: "Sınavı geçtim" }] },
  "line break inside a line": saying("Sınavı geçtim\nçok mutluyum"),
  "unknown key in a line": { ...GOOD, lines: [{ ...GOOD.lines[0], note: "x" }] },
  "the old plainText shape": { plainText: "Sınavı geçtim", meanings: GOOD.meanings },
  "gloss over the limit": {
    ...GOOD,
    meanings: [one, { ...two, gloss: "a".repeat(MAX_GLOSS_LENGTH + 1) }],
  },
  "emoji joined to a text symbol": saying("Geçtim 😀\u200D❤\uFE0E"),
  "lone surrogate in a line": saying("Sınavı \uD83D geçtim"),
  "bidi override in sense": { ...GOOD, meanings: [{ ...one, sense: "kut\u202Elama" }, two] },
  "bidi isolate in gloss": { ...GOOD, meanings: [one, { ...two, gloss: "Ağ\u2067lıyor." }] },
  "control character in gloss": { ...GOOD, meanings: [one, { ...two, gloss: "Ağ\u0000lıyor." }] },
};
for (const [name, output] of Object.entries(invalidOutputs)) {
  test(`invalid model output is never returned: ${name}`, async () => {
    const { handle, calls } = setup([() => upstream(output), () => upstream(output)]);
    await assertError(await handle(post({ text: SENTENCE })), 502, "GEMINI_BAD_OUTPUT");
    assert.equal(calls.length, 2);
  });
}

test("bare © is text in both the input and the translation", async () => {
  const output = saying("© 2026 Sınavı geçtim, çok mutluyum.");
  const { handle, calls } = setup([() => upstream(output)]);
  const response = await handle(post({ text: "© 2026 " + SENTENCE }));
  assert.equal(response.status, 200);
  assert.deepEqual(((await response.json()) as typeof GOOD).lines, output.lines);

  await assertError(await handle(post({ text: "Telif hakkı © 2026" })), 400, "NO_EMOJI");
  assert.equal(calls.length, 1);
});

test("a gloss may quote a joined emoji and use line breaks", async () => {
  const gloss = "👨\u200D💻 gibi\nyorumlandı.";
  const { handle } = setup([() => upstream({ ...GOOD, meanings: [one, { ...two, gloss }] })]);
  assert.equal((await handle(post({ text: SENTENCE }))).status, 200);
});

test("an oversized streamed body without Content-Length is cut off", async () => {
  const { handle, calls } = setup([]);
  let pulls = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls += 1;
      if (pulls > 1000) controller.close();
      else controller.enqueue(new Uint8Array(1024).fill(32));
    },
  });
  const request = post("", { body, duplex: "half" } as RequestInit);
  assert.equal(request.headers.get("content-length"), null);
  await assertError(await handle(request), 413, "BODY_TOO_LARGE");
  assert.ok(pulls <= MAX_BODY_BYTES / 1024 + 3, `read ${pulls} chunks`);
  assert.equal(calls.length, 0);
});

const meaningsFor = (count: number) =>
  Array.from({ length: count }, (_, ordinal) => ({ ...one, ordinal }));

test("5000 code points pass, even with every character escaped", async () => {
  const text = "𝒂".repeat(4999) + "🎉";
  assert.equal([...text].length, 5000);
  const escaped = JSON.stringify({ text }).replace(
    /[\uD800-\uDFFF]/g,
    (unit) => "\\u" + unit.charCodeAt(0).toString(16),
  );
  assert.ok(escaped.length > 59_000 && escaped.length <= MAX_BODY_BYTES);
  const output = { ...saying("a".repeat(6000)), meanings: meaningsFor(1) };
  const { handle } = setup([() => upstream(output), () => upstream(output)]);
  for (const body of [{ text }, escaped]) {
    assert.equal((await handle(post(body))).status, 200);
  }
});

test("a declared body over the cap is rejected", async () => {
  const { handle, calls } = setup([]);
  const body = JSON.stringify({ text: "a".repeat(MAX_BODY_BYTES) });
  await assertError(await handle(post(body)), 413, "BODY_TOO_LARGE");
  assert.equal(calls.length, 0);
});

test("100 emoji are listed with ordinals and need 100 meanings", async () => {
  const output = { ...GOOD, meanings: meaningsFor(100) };
  const short = { ...GOOD, meanings: meaningsFor(99) };
  const { handle, calls } = setup([
    () => upstream(output),
    () => upstream(short),
    () => upstream(short),
  ]);
  const text = "🎉 ".repeat(100);
  const response = await handle(post({ text }));
  assert.equal(((await response.json()) as typeof GOOD).meanings.length, 100);
  const sent = JSON.parse(JSON.parse(String(calls[0]!.init.body)).contents[0].parts[0].text);
  assert.equal(sent.emojiCount, 100);
  assert.deepEqual(
    sent.emojis.map((item: { ordinal: number }) => item.ordinal),
    Array.from({ length: 100 }, (_, index) => index),
  );
  await assertError(await handle(post({ text })), 502, "GEMINI_BAD_OUTPUT");
});

test("only lines with an emoji are requested and returned, without the chat prefix", async () => {
  const text = [
    "\u200E[10:15, 12.03.2026] Ada: Geçtim 🎉",
    "",
    "[10:16, 12.03.2026] Can: Harika",
    "12.03.2026 10:17 - Ada: Geçtim 🎉",
    "Geçtim 🎉",
  ].join("\r\n");
  const lines = [0, 3, 4].map((line) => ({ line, text: "Geçtim, yaşasın" }));
  const output = { lines, meanings: meaningsFor(3) };
  const [first, ...rest] = lines;
  const withPrefix = (prefix: string) => ({
    ...output,
    lines: [{ line: 0, text: prefix + " Geçtim, yaşasın" }, ...rest],
  });
  const altered = withPrefix("[10:16, 12.03.2026] Ada:");
  const { handle, calls } = setup([
    () => upstream(output),
    () => upstream(withPrefix("[10:15, 12.03.2026] Ada:")),
    ...[altered, altered].map((value) => () => upstream(value)),
    ...[1, 2].map(() => () => upstream({ ...output, lines: [first, rest[1], rest[0]] })),
    ...[1, 2].map(() => () => upstream({ ...output, lines: [first, rest[0]] })),
  ]);
  for (let i = 0; i < 2; i += 1) {
    const response = await handle(post({ text }));
    assert.deepEqual(((await response.json()) as typeof GOOD).lines, lines);
  }
  for (let i = 0; i < 3; i += 1) {
    await assertError(await handle(post({ text })), 502, "GEMINI_BAD_OUTPUT");
  }

  const sent = JSON.parse(JSON.parse(String(calls[0]!.init.body)).contents[0].parts[0].text);
  assert.equal(sent.text, text.replaceAll("\u200E", ""));
  assert.deepEqual(sent.lines, [0, 3, 4].map((line) => ({ line, text: "Geçtim 🎉" })));
  assert.equal(sent.emojis[0].before, "[10:15, 12.03.2026] Ada: Geçtim ");
});

test("an emoji in the sender's name leaves the prefix as written", () => {
  const text = "[10:15] Ada 🌸: Merhaba: nasılsın";
  assert.deepEqual(emojiLines(text, parseOccurrences(text)), [
    { line: 0, prefix: "[10:15] Ada 🌸:", body: "Merhaba: nasılsın" },
  ]);
});

test("a gloss may have several sentences; many emoji ask for brief ones", async () => {
  const gloss = "a".repeat(MAX_GLOSS_LENGTH);
  const many = "🎉 ".repeat(31).trim();
  const { handle, calls } = setup([
    () => upstream({ ...GOOD, meanings: [one, { ...two, gloss }] }),
    () => upstream({ ...GOOD, meanings: meaningsFor(31) }),
  ]);
  for (const text of [SENTENCE, many]) {
    assert.equal((await handle(post({ text }))).status, 200);
  }
  const details = calls.map(
    ({ init }) => JSON.parse(JSON.parse(String(init.body)).contents[0].parts[0].text).glossDetail,
  );
  assert.deepEqual(details, ["ayrıntılı", "kısa"]);
});

test("a MAX_TOKENS answer is an error, not a truncated translation", async () => {
  const { handle, calls } = setup([() => upstream(GOOD, "MAX_TOKENS")]);
  await assertError(await handle(post({ text: SENTENCE })), 502, "GEMINI_TRUNCATED");
  assert.equal(calls.length, 1);
});

test("timeouts grow with the input and stay under the route limit", () => {
  assert.deepEqual(translationTimeouts(400, 3), { attemptMs: 8_000, totalMs: 18_000 });
  const middle = translationTimeouts(4900, 40);
  assert.ok(middle.attemptMs > 8_000 && middle.totalMs > 18_000);
  assert.ok(translationTimeouts(400, 31).totalMs >= translationTimeouts(400, 30).totalMs);
  const longest = translationTimeouts(5000, 100);
  assert.ok(longest.attemptMs < longest.totalMs && longest.totalMs < 60_000);
  assert.ok(middle.totalMs < longest.totalMs);
});

test("invalid requests are rejected before upstream", async () => {
  const { handle, calls } = setup([]);
  const cases: [Request, number, string][] = [
    [post("{"), 400, "INVALID_JSON"],
    [post({ text: 5 }), 400, "INVALID_TEXT"],
    [post({ text: "Emoji yok" }), 400, "NO_EMOJI"],
    [post({ text: "a".repeat(5000) + "🎉" }), 400, "TEXT_TOO_LONG"],
    [post({ text: "🎉 ".repeat(101) }), 400, "TOO_MANY_EMOJI"],
    [
      post({ text: SENTENCE }, { headers: { "content-type": "text/plain" } }),
      415,
      "UNSUPPORTED_MEDIA_TYPE",
    ],
  ];
  for (const [request, status, code] of cases) {
    await assertError(await handle(request), status, code);
  }
  assert.equal(calls.length, 0);
});

test("a missing key returns 503 without calling upstream", async () => {
  const { handle, calls } = setup([], { getApiKey: () => undefined });
  await assertError(
    await handle(post({ text: SENTENCE })),
    503,
    "GEMINI_NOT_CONFIGURED",
  );
  assert.equal(calls.length, 0);
});

test("client and global limits return 429 with Retry-After", async () => {
  for (const name of ["clientLimiter", "globalLimiter"] as const) {
    const { handle, calls } = setup([() => upstream(GOOD)], {
      [name]: createMemoryRateLimiter({ limit: 1, windowMs: 30_000, now: () => 0 }),
    });
    assert.equal((await handle(post({ text: SENTENCE }))).status, 200);
    const response = await handle(post({ text: SENTENCE }));
    assert.equal(response.headers.get("retry-after"), "30");
    await assertError(response, 429, "RATE_LIMITED");
    assert.equal(calls.length, 1);
  }
});

test("only the configured IP header selects a client bucket", async () => {
  const cases: [string | undefined, string, number][] = [
    [undefined, "192.0.2.1", 200],
    ["x-client-ip", "192.0.2.1", 200],
    ["x-real-ip", "198.51.100.7, 192.0.2.1", 200],
    ["x-real-ip", "192.0.2.1", 429],
  ];
  for (const [trustedIpHeader, address, expected] of cases) {
    const { handle } = setup([() => upstream(GOOD), () => upstream(GOOD)], {
      trustedIpHeader,
      clientLimiter: createMemoryRateLimiter({ limit: 1, windowMs: 30_000, now: () => 0 }),
    });
    const headers = {
      "content-type": "application/json",
      "x-real-ip": address,
      "x-forwarded-for": "192.0.2.1",
      "x-vercel-forwarded-for": "192.0.2.1",
    };
    await handle(post({ text: SENTENCE }, { headers }));
    const second = await handle(post({ text: SENTENCE }, { headers }));
    assert.equal(second.status, expected, trustedIpHeader + " " + address);
  }
});

test("the key and the sentence never reach responses or logs", async (t) => {
  const printed: unknown[] = [];
  for (const method of ["log", "info", "warn", "error"] as const) {
    t.mock.method(console, method, (...args: unknown[]) => printed.push(args));
  }
  const replies: Reply[] = [
    () => upstream(GOOD),
    () => Response.json({ error: { message: `${KEY} ${SENTENCE}` } }, { status: 403 }),
    () => {
      throw new Error(`${KEY} ${SENTENCE}`);
    },
    () => Response.json({ error: { message: KEY } }, { status: 500 }),
  ];
  // log: undefined exercises the real console logger.
  const { handle } = setup(replies, { log: undefined });
  let output = "";
  for (let i = 0; i < 3; i += 1) {
    const response = await handle(post({ text: SENTENCE }));
    output += JSON.stringify([...response.headers]) + (await response.text());
  }
  assert.equal(printed.length, 4);
  output += JSON.stringify(printed);
  assert.ok(!output.includes(KEY));
  assert.ok(!output.includes(SENTENCE));
});
