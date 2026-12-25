import type { ApiError, TranslationResult } from "@/lib/contracts";
import { translationTimeouts } from "@/lib/server/translation-limits";

/** Added to the server's own deadline, so its message arrives first. */
const EXTRA_TIMEOUT_MS = 8_000;

export type GeminiOutcome =
  | { ok: true; result: TranslationResult }
  | { ok: false; message: string; retryAfterSeconds: number | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTranslationResult(value: unknown): value is TranslationResult {
  return (
    isRecord(value) &&
    typeof value.plainText === "string" &&
    typeof value.version === "string" &&
    Array.isArray(value.meanings) &&
    isRecord(value.index)
  );
}

function isApiError(value: unknown): value is ApiError {
  return isRecord(value) && typeof value.message === "string";
}

function readRetryAfter(response: Response): number | null {
  const seconds = Number(response.headers.get("Retry-After"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** Never throws. Callers must ignore the outcome after aborting `signal`. */
export async function translateWithGemini(
  text: string,
  emojiCount: number,
  signal: AbortSignal,
): Promise<GeminiOutcome> {
  const { totalMs } = translationTimeouts([...text].length, emojiCount);
  try {
    const response = await fetch("/api/ceviri/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(totalMs + EXTRA_TIMEOUT_MS),
      ]),
    });
    const body: unknown = await response.json().catch(() => null);

    if (response.ok && isTranslationResult(body)) {
      return { ok: true, result: body };
    }
    return {
      ok: false,
      message:
        !response.ok && isApiError(body)
          ? body.message
          : response.status === 429
            ? "Çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin."
            : "Gemini’den geçerli bir yanıt alınamadı. Yeniden deneyin.",
      retryAfterSeconds: readRetryAfter(response),
    };
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      message: timedOut
        ? "Yanıt zamanında gelmedi. Yeniden deneyin."
        : "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.",
      retryAfterSeconds: null,
    };
  }
}
