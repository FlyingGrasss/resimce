import { parseOccurrences } from "@/lib/emoji";
import { createGeminiHandler } from "@/lib/server/gemini";
import { createMemoryRateLimiter } from "@/lib/server/rate-limit";

/** Slightly above the handler's own 12 s deadline. */
export const maxDuration = 15;

const handle = createGeminiHandler({
  parseOccurrences,
  clientLimiter: createMemoryRateLimiter({ limit: 20, windowMs: 60_000 }),
  globalLimiter: createMemoryRateLimiter({ limit: 60, windowMs: 60_000 }),
  getApiKey: () => process.env.GEMINI_API_KEY,
  trustedIpHeader: process.env.TRUSTED_IP_HEADER?.trim(),
});

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}
