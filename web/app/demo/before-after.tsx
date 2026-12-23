"use client";

import { type CSSProperties, useState } from "react";

/** Drag (or use the arrow keys) between the original photo and the try-on, as in the extension. */
export function BeforeAfter({ before, after, title }: { before: string; after: string; title: string }) {
  const [split, setSplit] = useState(50);
  const [intro, setIntro] = useState(true);

  return (
    <div className={`demo-slider ${intro ? "intro" : ""}`} style={{ "--split": `${split}%` } as CSSProperties}>
      {/* Not next/image: it re-encodes, and Clothsy's bytes must stay unmodified to keep their AI label. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={`The demo shopper wearing ${title} (AI-generated preview)`} className="block w-full" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="" className="demo-before" />
      <span className="demo-line" aria-hidden="true">
        <span className="demo-knob">‹ ›</span>
      </span>
      <span className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/75 px-2.5 py-1.5 text-xs font-semibold text-white">
        <span>Original photo</span>
        <span>AI-generated preview</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        aria-label="Drag to compare the original photo with the try-on"
        onPointerDown={() => setIntro(false)}
        onKeyDown={() => setIntro(false)}
        onChange={(event) => {
          setIntro(false);
          setSplit(Number(event.target.value));
        }}
      />
    </div>
  );
}
