import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteName, siteTagline, socialImage } from "@/lib/site";

export const alt = socialImage.alt;
export const size = { width: socialImage.width, height: socialImage.height };
export const contentType = socialImage.type;

const readAsset = (name: string) =>
  readFile(join(process.cwd(), "src/assets/geist", name));

export default async function Image() {
  const [regular, bold, icon] = await Promise.all([
    readAsset("Geist-Regular.ttf"),
    readAsset("Geist-Bold.ttf"),
    readFile(join(process.cwd(), "src/app/icon.svg"), "base64"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#ffffff",
          color: "#18181b",
          fontFamily: "Geist",
        }}
      >
        <img
          src={`data:image/svg+xml;base64,${icon}`}
          width={96}
          height={96}
          alt=""
        />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 168,
              fontWeight: 700,
              letterSpacing: "-0.04em",
              lineHeight: 1,
            }}
          >
            {siteName}
          </div>
          <div style={{ marginTop: 32, fontSize: 40, lineHeight: 1.3 }}>
            {siteTagline}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            borderTop: "2px solid #e4e4e7",
            paddingTop: 28,
            fontSize: 28,
            color: "#71717a",
          }}
        >
          TÜBİTAK 2204-A lise araştırma projesi
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
