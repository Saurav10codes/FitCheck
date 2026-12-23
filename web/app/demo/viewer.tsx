"use client";

import { useState } from "react";
import type { DemoItem } from "@/lib/demo";
import { BeforeAfter } from "./before-after";
import { CardLines } from "./card-lines";

/** Pick a recorded try-on; see it before/after with its decision card. */
export function Viewer({ person, items }: { person: string; items: DemoItem[] }) {
  const [index, setIndex] = useState(0);
  const item = items[index];

  return (
    <div className="grid items-start gap-6 sm:grid-cols-2">
      {/* The key replays the opening sweep for each item. */}
      <BeforeAfter key={item.key} before={person} after={item.image} title={item.title} />
      <div className="grid gap-5">
        <ul className="grid grid-cols-4 gap-2">
          {items.map((option, i) => (
            <li key={option.key}>
              <button
                type="button"
                aria-pressed={i === index}
                aria-label={`${option.title}, ${option.store}`}
                onClick={() => setIndex(i)}
                className="block w-full cursor-pointer overflow-hidden rounded-lg outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-ink"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={option.image} alt="" className="aspect-3/4 w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
        <div className="grid gap-1" aria-live="polite">
          <p className="text-sm text-muted">
            {item.store}
            {item.price && ` · ${item.price}`}
          </p>
          <h3 className="text-lg font-semibold">{item.title}</h3>
          <p className="text-sm text-muted">
            {item.latencyMs && `Rendered in ${(item.latencyMs / 1000).toFixed(1)} s · `}
            <a href={item.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Open on {item.store}
            </a>
          </p>
        </div>
        {item.card && (
          <div className="grid gap-3 border-t border-line pt-4">
            <p className="text-[15px]">
              <strong>Decision card</strong> · {item.card.summary}
            </p>
            <CardLines signals={item.card.signals} />
            {item.card.unknowns.length > 0 && (
              <p className="text-sm text-muted">
                <strong>Not on the page:</strong> {item.card.unknowns.join(" · ")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
