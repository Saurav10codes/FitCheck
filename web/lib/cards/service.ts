import { decisionCard, type CardRequest, type DecisionCard, type Verdict, type VerdictRequest } from '@fitcheck/shared/contract';
import { ZodError } from 'zod';
import { ApiError } from '../server/errors';
import { sha256Hex } from '../server/images';
import type { Install, TryOnStore } from '../store/types';
import { type CardGenerator, PROMPT_VERSION } from './generator';
import { GroqError } from './groq';

/** Groq fetches the garment photo through this link; it only needs to live for the request. */
const IMAGE_URL_TTL_SECONDS = 10 * 60;

/**
 * Decision Cards and verdicts, cached by content so each is generated once.
 * Only product-page text and garment photos reach the model: never the shopper's photo or a try-on.
 */
export class CardService {
  constructor(private readonly deps: { store: TryOnStore; generator: CardGenerator }) {}

  async card(install: Install, request: CardRequest): Promise<DecisionCard> {
    const { store, generator } = this.deps;
    const key = sha256Hex(
      JSON.stringify(['card', PROMPT_VERSION, generator.model, request.garmentKey, request.title, request.price ?? '', request.snippets]),
    );
    const cached = await store.findCard(key);
    if (cached) return decisionCard.parse(cached);

    const card = await this.generate(async () => {
      const garment = await store.findGarmentImage(install.id, request.garmentKey);
      const imageUrl = garment ? await store.signedUrl(garment.storagePath, IMAGE_URL_TTL_SECONDS) : undefined;
      return generator.card({ ...request, imageUrl });
    });
    await store.saveCard(key, 'card', card, generator.model, PROMPT_VERSION);
    return card;
  }

  async verdict({ items }: VerdictRequest): Promise<Verdict> {
    const { store, generator } = this.deps;
    const key = sha256Hex(
      JSON.stringify(['verdict', PROMPT_VERSION, generator.model, items.map((i) => [i.garmentKey, i.title, i.price ?? '', i.card])]),
    );
    const cached = await store.findCard(key);
    if (cached) return cached as Verdict;

    const verdict = await this.generate(() => generator.verdict(items));
    await store.saveCard(key, 'verdict', verdict, generator.model, PROMPT_VERSION);
    return verdict;
  }

  private async generate<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof GroqError && error.status === 429) {
        throw new ApiError(429, 'RATE_LIMITED', 'Too many cards at once. Retrying shortly.', error.retryAfterSeconds ?? 10);
      }
      if (error instanceof GroqError || error instanceof ZodError) {
        console.error('Card generation failed:', error.message);
        throw new ApiError(502, 'UPSTREAM_ERROR', "Couldn't write the decision card right now.");
      }
      throw error;
    }
  }
}
