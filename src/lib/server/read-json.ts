export type ReadJsonFailure =
  | "unsupported_type"
  | "too_large"
  | "malformed"
  | "aborted";

export type ReadJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: ReadJsonFailure };

/**
 * Reads a JSON body with a byte cap that is enforced while streaming, so a
 * missing or false Content-Length cannot bypass it.
 */
export async function readJson(
  request: Request,
  maxBytes: number,
  signal: AbortSignal = request.signal,
): Promise<ReadJsonResult> {
  const mediaType = request.headers.get("content-type")?.split(";")[0];
  if (mediaType?.trim().toLowerCase() !== "application/json") {
    return { ok: false, reason: "unsupported_type" };
  }
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return { ok: false, reason: "too_large" };
  }
  if (!request.body) return { ok: false, reason: "malformed" };
  if (signal.aborted) return { ok: false, reason: "aborted" };

  const reader = request.body.getReader();
  const cancel = () => void reader.cancel().catch(() => {});
  // Cancelling settles a pending read, so a stalled upload cannot hang here.
  signal.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) return { ok: false, reason: "aborted" };
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        cancel();
        return { ok: false, reason: "too_large" };
      }
      json += decoder.decode(value, { stream: true });
    }
    json += decoder.decode();
    return { ok: true, value: JSON.parse(json) as unknown };
  } catch {
    cancel();
    return { ok: false, reason: signal.aborted ? "aborted" : "malformed" };
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
