"use client"; // A tap swaps the emoji for its meaning.

import { useEffect, useState } from "react";

/** A chat bubble whose emoji turns into the meaning it has in that sentence. */
export function MeaningBubble({
  text,
  glyph,
  meaning,
  side = "left",
  revealAfterMs,
}: {
  text: string;
  glyph: string;
  meaning: string;
  side?: "left" | "right";
  /** Reveals the meaning once by itself, to show what the bubbles do. */
  revealAfterMs?: number;
}) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (revealAfterMs === undefined) return;
    const timer = setTimeout(() => setRevealed(true), revealAfterMs);
    return () => clearTimeout(timer);
  }, [revealAfterMs]);

  const layer =
    "col-start-1 row-start-1 transition duration-300 motion-reduce:transition-none";

  return (
    <button
      type="button"
      aria-pressed={revealed}
      onClick={() => setRevealed(!revealed)}
      className={`block w-fit max-w-full rounded-bubble px-4 py-3 text-left text-lg leading-8 ${
        side === "left"
          ? "rounded-bl-sm bg-subtle"
          : "ml-auto rounded-br-sm bg-accent-soft"
      }`}
    >
      {text}{" "}
      <span className="inline-grid items-center align-bottom">
        <span
          aria-hidden={revealed}
          className={`${layer} ${revealed ? "scale-50 opacity-0" : ""}`}
        >
          {glyph}
        </span>
        <span
          aria-hidden={!revealed}
          className={`${layer} font-bold ${revealed ? "" : "scale-90 opacity-0"}`}
        >
          ({meaning})
        </span>
      </span>
    </button>
  );
}
