/** Copies the browser runtime of the small model to public/ort, so that it is served from our own site. */
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/ort", { recursive: true });
for (const file of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) {
  cpSync(`node_modules/onnxruntime-web/dist/${file}`, `public/ort/${file}`);
}