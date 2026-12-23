import type { DemoItem } from "@/lib/demo";

const TONES = {
  plus: { mark: "+", label: "In its favour", color: "bg-green-700" },
  neutral: { mark: "•", label: "Information", color: "bg-muted" },
  watch: { mark: "!", label: "Caution", color: "bg-amber-700" },
} as const;

/** A decision card's lines, marked as in the extension. */
export function CardLines({ signals }: { signals: NonNullable<DemoItem["card"]>["signals"] }) {
  return (
    <ul className="grid gap-1.5 text-sm">
      {signals.map(({ text, tone }) => (
        <li key={text} className="grid grid-cols-[22px_1fr]">
          <span
            role="img"
            aria-label={TONES[tone].label}
            className={`mt-0.5 grid h-4 w-4 place-items-center rounded-full text-[11px] font-bold text-white ${TONES[tone].color}`}
          >
            {TONES[tone].mark}
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}
