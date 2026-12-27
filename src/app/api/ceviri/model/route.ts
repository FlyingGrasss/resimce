import { createMemoryRateLimiter } from "@/lib/server/rate-limit";
import { createModelHandler } from "@/lib/server/large-model";

export const maxDuration = 15;

const handle = createModelHandler({
  clientLimiter: createMemoryRateLimiter({ limit: 30, windowMs: 60_000 }),
  globalLimiter: createMemoryRateLimiter({ limit: 120, windowMs: 60_000 }),
  getServer: () => ({
    url: process.env.MODEL_SERVER_URL?.trim(),
    secret: process.env.MODEL_SERVER_SECRET?.trim(),
  }),
  trustedIpHeader: process.env.TRUSTED_IP_HEADER?.trim(),
});

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}