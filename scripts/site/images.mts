/**
 * Renders the static social images and the large icon into public/.
 * Run: node scripts/site/images.mts
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ImageResponse } from "next/og.js";
import { createElement as h } from "react";
import { siteName, siteTagline } from "../../src/lib/site.ts";

// sharp comes with Next, so it is resolved from there.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const asset = (name: string) => new URL(`../../src/assets/${name}`, import.meta.url);
const output = (name: string) => fileURLToPath(new URL(`../../public/${name}`, import.meta.url));

const [regular, bold, icon] = await Promise.all([
  readFile(asset("geist/Geist-Regular.ttf")),
  readFile(asset("geist/Geist-Bold.ttf")),
  readFile(asset("icon.svg")),
]);

async function socialImage(name: string, width: number, height: number) {
  const image = new ImageResponse(
    h(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#ffffff",
          color: "#18181b",
          fontFamily: "Geist",
        },
      },
      h("img", {
        src: `data:image/svg+xml;base64,${icon.toString("base64")}`,
        width: 96,
        height: 96,
      }),
      h(
        "div",
        { style: { display: "flex", flexDirection: "column" } },
        h(
          "div",
          { style: { fontSize: 168, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1 } },
          siteName,
        ),
        h("div", { style: { marginTop: 32, fontSize: 40, lineHeight: 1.3 } }, siteTagline),
      ),
      h(
        "div",
        {
          style: {
            display: "flex",
            borderTop: "2px solid #e4e4e7",
            paddingTop: 28,
            fontSize: 28,
            color: "#71717a",
          },
        },
        "TÜBİTAK 2204-A lise araştırma projesi",
      ),
    ),
    {
      width,
      height,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
  await sharp(Buffer.from(await image.arrayBuffer()))
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toFile(output(name));
}

await socialImage("opengraph-image.jpg", 1200, 630);
await socialImage("twitter-image.jpg", 1200, 675);
// 72 dpi draws the 32-unit icon at 32 px, so this density draws it at 1080 px.
await sharp(icon, { density: (72 * 1080) / 32 }).resize(1080, 1080).png().toFile(output("icon.png"));

for (const name of ["opengraph-image.jpg", "twitter-image.jpg", "icon.png", "apple-touch-icon.png"]) {
  const { format, width, height } = await sharp(output(name)).metadata();
  console.log(name, format, `${width}x${height}`);
}
