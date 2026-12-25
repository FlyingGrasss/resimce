import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Prerendered at build time, so the dictionary stays out of the JS bundle.
export const dynamic = "force-static";

export async function GET() {
  const json = await readFile(join(process.cwd(), "src/generated/emoji.json"), "utf8");
  return new Response(json, { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
