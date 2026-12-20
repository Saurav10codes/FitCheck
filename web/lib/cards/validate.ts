import { IMAGE_SOURCE, type DecisionCard, type Verdict, type VerdictRequest } from '@fitcheck/shared/contract';
import { z } from 'zod';

/** What the model returns for a card, before validation. */
export const rawCard = z.object({
  summary: z.string(),
  signals: z.array(
    z.object({
      topic: z.enum(['fabric', 'fit', 'care', 'returns', 'price', 'style', 'other']),
      text: z.string(),
      tone: z.enum(['plus', 'neutral', 'watch']),
      sources: z.array(z.string()),
    }),
  ),
  unknowns: z.array(z.string()),
});
export type RawCard = z.infer<typeof rawCard>;

export const rawVerdict = z.object({
  pick: z.string(),
  headline: z.string(),
  reasons: z.array(z.object({ text: z.string(), sources: z.array(z.string()) })),
  tradeoffs: z.array(z.string()),
});
export type RawVerdict = z.infer<typeof rawVerdict>;

export const LETTERS = ['A', 'B', 'C'] as const;

/**
 * Keeps only signals whose every source exists: a snippet id that was sent, or IMG when a photo was.
 * A made-up citation usually means a made-up claim, so the whole line goes.
 */
export function validateCard(raw: RawCard, snippetIds: Set<string>, hasImage: boolean, model: string): DecisionCard {
  const known = (source: string) => snippetIds.has(source) || (hasImage && source === IMAGE_SOURCE);
  const signals = raw.signals
    .filter((signal) => signal.sources.length > 0 && signal.sources.every(known))
    .slice(0, 8)
    .map((signal) => ({ ...signal, text: signal.text.slice(0, 200), sources: [...new Set(signal.sources)].slice(0, 6) }));
  return {
    summary: raw.summary.slice(0, 300),
    signals,
    unknowns: raw.unknowns.slice(0, 6).map((unknown) => unknown.slice(0, 200)),
    model,
  };
}

/**
 * Keeps reasons whose sources are real card sources (`B:S2` = item B cites S2). With no reason left
 * standing, there is no evidence-backed pick, so the verdict picks nothing.
 */
export function validateVerdict(raw: RawVerdict, items: VerdictRequest['items'], model: string): Verdict {
  const sources = new Map(items.map((item, i) => [LETTERS[i], new Set(item.card.signals.flatMap((s) => s.sources))]));
  const known = (ref: string) => {
    const [letter, source, extra] = ref.split(':');
    return !extra && !!letter && !!source && !!sources.get(letter as (typeof LETTERS)[number])?.has(source);
  };
  const reasons = raw.reasons
    .filter((reason) => reason.sources.length > 0 && reason.sources.every(known))
    .slice(0, 5)
    .map((reason) => ({ text: reason.text.slice(0, 240), sources: reason.sources.slice(0, 6) }));
  const index = (LETTERS as readonly string[]).indexOf(raw.pick);
  const picked = reasons.length > 0 && index >= 0 && index < items.length ? items[index] : undefined;
  return {
    pick: picked?.garmentKey ?? null,
    headline: picked ? raw.headline.slice(0, 200) : 'The product pages don’t give enough evidence to pick one.',
    reasons,
    tradeoffs: raw.tradeoffs.slice(0, 4).map((t) => t.slice(0, 240)),
    model,
  };
}
