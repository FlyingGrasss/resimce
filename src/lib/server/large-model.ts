import { parseOccurrences } from "../emoji.ts";
import { linesToRead, type Prediction } from "../project-model.ts";
import { clientAddress, type RateLimiter } from "./rate-limit.ts";
import { readJson } from "./read-json.ts";
import { MAX_CODE_POINTS, MAX_EMOJI } from "./translation-limits.ts";

/** JSON can write one character with up to 12 bytes. */
const MAX_BODY_BYTES = MAX_CODE_POINTS * 12 + 100;

export interface ModelHandlerDeps {
  clientLimiter: RateLimiter;
  globalLimiter: RateLimiter;
  getServer: () => { url?: string; secret?: string };
  trustedIpHeader: string | undefined;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

function reply(value: unknown, status: number, headers?: HeadersInit): Response {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
const fail = (status: number, code: string, message: string) => reply({ code, message }, status);

function tooMany(seconds: number): Response {
  return reply(
    { code: "RATE_LIMITED", message: "Çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin." },
    429,
    { "Retry-After": String(seconds) },
  );
}

function isPrediction(value: unknown): value is Prediction {
  if (typeof value !== "object" || value === null) return false;
  const { ordinal, sense, probabilities } = value as Record<string, unknown>;
  return (
    Number.isInteger(ordinal) &&
    typeof sense === "string" &&
    Array.isArray(probabilities) &&
    probabilities.every((p) => typeof p === "number" && p >= 0 && p <= 1)
  );
}

export function isPredictions(value: unknown, lines: number): value is Prediction[][] {
  return (
    Array.isArray(value) &&
    value.length === lines &&
    value.every((line) => Array.isArray(line) && line.every(isPrediction))
  );
}

/** Passes the text to the home server that runs the large model. Nothing is logged. */
export function createModelHandler(deps: ModelHandlerDeps) {
  return async function handle(request: Request): Promise<Response> {
    try {
      const address = clientAddress(request.headers, deps.trustedIpHeader);
      if (address) {
        const decision = await deps.clientLimiter.check(address);
        if (!decision.allowed) return tooMany(decision.retryAfterSeconds);
      }
      const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(deps.timeoutMs ?? 10_000)]);
      const body = await readJson(request, MAX_BODY_BYTES, deadline);
      if (!body.ok) {
        if (body.reason === "too_large") return fail(413, "BODY_TOO_LARGE", "Gönderilen veri çok büyük.");
        if (body.reason === "aborted") return fail(408, "REQUEST_TIMEOUT", "İstek zamanında tamamlanmadı.");
        return fail(400, "INVALID_JSON", "İstek geçerli bir JSON değil.");
      }
      const text = (body.value as { text?: unknown } | null)?.text;
      if (typeof text !== "string" || !text.isWellFormed() || [...text].length > MAX_CODE_POINTS) {
        return fail(400, "INVALID_TEXT", "Metin geçerli değil.");
      }
      const count = parseOccurrences(text).length;
      if (count === 0 || count > MAX_EMOJI) {
        return fail(400, "INVALID_TEXT", `Metinde 1 ile ${MAX_EMOJI} arasında resimce olmalıdır.`);
      }
      const { url, secret } = deps.getServer();
      if (!url || !secret) return fail(503, "MODEL_UNAVAILABLE", "Büyük model şu anda kullanılamıyor.");
      const decision = await deps.globalLimiter.check("global");
      if (!decision.allowed) return tooMany(decision.retryAfterSeconds);

      const lines = linesToRead(text);
      const answer = await (deps.fetch ?? fetch)(`${url.replace(/\/$/, "")}/tahmin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ lines }),
        signal: deadline,
        redirect: "error",
        cache: "no-store",
      }).then(
        async (r) => (r.ok ? ((await r.json()) as { predictions?: unknown }) : null),
        () => null,
      ).catch(() => null);
      if (!isPredictions(answer?.predictions, lines.length)) {
        return fail(503, "MODEL_UNAVAILABLE", "Büyük model şu anda kullanılamıyor.");
      }
      return reply({ predictions: answer.predictions }, 200);
    } catch {
      return fail(500, "INTERNAL_ERROR", "Beklenmeyen bir hata oluştu. Yeniden deneyin.");
    }
  };
}