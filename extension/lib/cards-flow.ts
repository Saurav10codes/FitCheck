import type { Verdict } from '@fitcheck/shared/contract';
import { type Api, ApiError, isUnknownInstall } from './api';
import { type RailItem, type Session, storage } from './storage';

export interface CardResult {
  /** Seconds to wait before asking again (Groq's per-minute token budget). */
  retryAfterSeconds?: number;
}

/** Item with page facts but no card yet: ask the API for its Decision Card and store it on the item. */
export async function fetchCard(api: Pick<Api, 'card'>, session: Session, item: RailItem): Promise<CardResult> {
  const { product } = item;
  if (item.card || item.cardFailed || !product.snippets) return {};
  try {
    const card = await api.card(session.token, {
      garmentKey: item.garmentKey,
      title: product.title,
      store: product.store,
      price: product.price,
      currency: product.currency,
      snippets: product.snippets,
    });
    const latest = (await storage.getItem(item.garmentKey)) ?? item;
    await storage.saveItem({ ...latest, card });
    return {};
  } catch (error) {
    if (error instanceof ApiError && (error.code === 'RATE_LIMITED' || error.code === 'NETWORK')) {
      return { retryAfterSeconds: error.retryAfterSeconds ?? 15 };
    }
    if (isUnknownInstall(error)) return {};
    const latest = (await storage.getItem(item.garmentKey)) ?? item;
    await storage.saveItem({ ...latest, cardFailed: true });
    return {};
  }
}

/** Same items (in order A, B, C) with the same cards → same verdict. */
export function verdictKey(items: RailItem[]): string {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(items.map((item) => [item.garmentKey, item.card]))) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return `${items.map((item) => item.garmentKey).join('|')}#${(hash >>> 0).toString(16)}`;
}

/** The verdict for 2–3 pinned items with cards, from local storage or the API (which caches it too). */
export async function fetchVerdict(api: Pick<Api, 'verdict'>, session: Session, items: RailItem[]): Promise<Verdict> {
  const key = verdictKey(items);
  const stored = await storage.getVerdict(key);
  if (stored) return stored;
  const verdict = await api.verdict(session.token, {
    items: items.map((item) => ({
      garmentKey: item.garmentKey,
      title: item.product.title,
      store: item.product.store,
      price: item.product.price,
      currency: item.product.currency,
      // Items without a card are filtered out by the caller.
      card: item.card!,
    })),
  });
  await storage.setVerdict(key, verdict);
  return verdict;
}
