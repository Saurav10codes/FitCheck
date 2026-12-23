import {
  CARD_TONES,
  CARD_TOPICS,
  IMAGE_SOURCE,
  type CardRequest,
  type DecisionCard,
  type Verdict,
  type VerdictRequest,
} from '@fitcheck/shared/contract';
import { GroqError, groqJson } from './groq';
import { LETTERS, rawCard, rawVerdict, validateCard, validateVerdict } from './validate';

/** Bump when the prompts or schemas change: cached cards from older prompts are not reused. */
export const PROMPT_VERSION = 'card-v3';

export interface CardInput extends CardRequest {
  /** The garment photo (never the shopper or a try-on result). */
  imageUrl?: string;
}

export interface CardGenerator {
  readonly model: string;
  card(input: CardInput): Promise<DecisionCard>;
  /** Text only: it reads the cards (whose IMG signals carry colour and style), keeping it within Groq's token budget. */
  verdict(items: VerdictRequest['items']): Promise<Verdict>;
}

const strictObject = (properties: Record<string, unknown>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
const stringArray = { type: 'array', items: { type: 'string' } };

const CARD_SCHEMA = strictObject({
  summary: { type: 'string' },
  signals: {
    type: 'array',
    items: strictObject({
      topic: { type: 'string', enum: [...CARD_TOPICS] },
      text: { type: 'string' },
      tone: { type: 'string', enum: [...CARD_TONES] },
      sources: stringArray,
    }),
  },
  unknowns: stringArray,
});

const verdictSchema = (count: number) =>
  strictObject({
    pick: { type: 'string', enum: [...LETTERS.slice(0, count), 'none'] },
    headline: { type: 'string' },
    reasons: { type: 'array', items: strictObject({ text: { type: 'string' }, sources: stringArray }) },
    tradeoffs: stringArray,
  });

const CARD_SYSTEM = `You write a short, honest buying card for one clothing item, from its product page.
Use only the numbered page snippets and, if attached, the product photo.
- Every signal cites the snippet ids it rests on, e.g. ["S2"]. Facts seen only in the photo (colour, style) cite "${IMAGE_SOURCE}".
- Never state fabric, fit, care, returns or price facts that no snippet states. Cite the snippet that states the fact.
- tone: "plus" helps the buyer, "watch" is a caution, "neutral" is plain information.
- unknowns: important facts this page doesn't state, e.g. "Fabric composition isn't on this page".
- No scores, ratings or percentages. The try-on preview can't show true fit, so don't claim it does.
- 3 to 6 signals of at most 20 words each; summary at most 25 words.`;

const VERDICT_SYSTEM = `You help a shopper choose between clothing items they tried on virtually.
The try-ons are AI previews, so true fit can't be judged from them. Use only the decision cards.
- Pick the item with the strongest evidence for buying it (fabric, fit notes, care, returns, price, versatility), or "none" if the evidence doesn't favour one.
- Every reason cites card sources as "<letter>:<source>", e.g. "B:S2" or "A:${IMAGE_SOURCE}". Cite only sources that appear in that item's card, and only the source that states the fact.
- When a card doesn't mention something (lining, returns, fabric), call it "not stated"; never claim the item lacks it.
- Repeat what the cards state; don't infer qualities from it. Never claim durability, warmth, weather resistance, comfort, quality or value unless a card says so in those words. A fact both cards state favours neither.
- Name items by a short form of their title ("the bomber jacket"), never "Item A" or a bare letter. Letters belong only in sources.
- tradeoffs: what the shopper gives up with the pick, and which items pair well together if the cards' colour and style signals show it.
- No scores or percentages. Headline at most 15 words; 2 to 4 reasons of at most 25 words each.`;

/** The price, when known, becomes one more numbered snippet so a card can cite it like any page fact. */
function snippetsWithPrice(input: CardInput): CardInput['snippets'] {
  if (!input.price) return input.snippets;
  const next = Math.max(0, ...input.snippets.map((s) => Number(s.id.slice(1)))) + 1;
  return [...input.snippets, { id: `S${next}`, text: `Price: ${input.price} ${input.currency ?? ''}`.trim() }];
}

function cardPrompt(input: CardInput, snippets: CardInput['snippets']): string {
  const lines = snippets.length ? snippets.map((s) => `${s.id}: ${s.text}`).join('\n') : '(none)';
  return `Product: ${input.title}\nStore: ${input.store}\n\nPage snippets:\n${lines}`;
}

function verdictPrompt(items: VerdictRequest['items']): string {
  return items
    .map((item, i) => {
      const signals = item.card.signals.map((s) => `- [${s.tone}] ${s.text} (sources: ${s.sources.join(', ')})`).join('\n');
      const price = item.price ? `${item.price} ${item.currency ?? ''}`.trim() : 'not given';
      return `Item ${LETTERS[i]}: ${item.title} (${item.store}, price ${price})\nSummary: ${item.card.summary}\n${signals}\nNot on the page: ${item.card.unknowns.join('; ') || 'nothing noted'}`;
    })
    .join('\n\n');
}

export function createGroqGenerator(apiKey: string, model: string): CardGenerator {
  return {
    model,
    async card(input) {
      const snippets = snippetsWithPrice(input);
      const ask = (imageUrl?: string) =>
        groqJson(apiKey, model, {
          system: CARD_SYSTEM,
          text: cardPrompt(input, snippets),
          imageUrls: imageUrl ? [imageUrl] : [],
          schemaName: 'decision_card',
          schema: CARD_SCHEMA,
        });
      let raw: unknown;
      let usedImage = !!input.imageUrl;
      try {
        raw = await ask(input.imageUrl);
      } catch (error) {
        // Groq may fail to fetch the photo; the page text alone still makes a useful card.
        if (!(error instanceof GroqError) || !input.imageUrl || error.status === 429) throw error;
        raw = await ask();
        usedImage = false;
      }
      return validateCard(rawCard.parse(raw), new Set(snippets.map((s) => s.id)), usedImage, model);
    },
    async verdict(items) {
      const raw = await groqJson(apiKey, model, {
        system: VERDICT_SYSTEM,
        text: verdictPrompt(items),
        schemaName: 'verdict',
        schema: verdictSchema(items.length),
      });
      return validateVerdict(rawVerdict.parse(raw), items, model);
    },
  };
}

/** Placeholder cards for UI work without a model. Clearly labelled; never presented as analysis. */
export function createMockGenerator(): CardGenerator {
  return {
    model: 'mock',
    async card(input) {
      return {
        summary: `Mock card for ${input.title}: no model was called.`,
        signals: input.snippets.slice(0, 3).map((s) => ({
          topic: 'other' as const,
          text: s.text.slice(0, 120),
          tone: 'neutral' as const,
          sources: [s.id],
        })),
        unknowns: ['Mock mode: set GROQ_API_KEY for real cards.'],
        model: 'mock',
      };
    },
    async verdict(items) {
      const first = items[0];
      return {
        pick: null,
        headline: 'Mock verdict: no model was called.',
        reasons: [],
        tradeoffs: first ? [`Compare ${items.map((i) => i.title).join(' and ')} yourself for now.`] : [],
        model: 'mock',
      };
    },
  };
}
