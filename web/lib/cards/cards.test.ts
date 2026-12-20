import type { CardRequest, DecisionCard, VerdictRequest } from '@fitcheck/shared/contract';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../store/memory';
import { type CardGenerator, createMockGenerator } from './generator';
import { CardService } from './service';
import { validateCard, validateVerdict } from './validate';

const card = (sources: string[][]): DecisionCard => ({
  summary: 'Summary',
  signals: sources.map((s, i) => ({ topic: 'fabric', text: `signal ${i}`, tone: 'plus', sources: s })),
  unknowns: [],
  model: 'test',
});

describe('validateCard', () => {
  it('drops signals citing snippets that were never sent, and IMG when no photo was sent', () => {
    const raw = {
      summary: 'A jacket',
      signals: [
        { topic: 'fabric' as const, text: 'Faux leather', tone: 'neutral' as const, sources: ['S1'] },
        { topic: 'returns' as const, text: 'Free returns', tone: 'plus' as const, sources: ['S9'] },
        { topic: 'style' as const, text: 'Black', tone: 'neutral' as const, sources: ['IMG'] },
        { topic: 'fit' as const, text: 'Uncited', tone: 'plus' as const, sources: [] },
      ],
      unknowns: ['Care instructions not on this page'],
    };
    expect(validateCard(raw, new Set(['S1', 'S2']), true, 'm').signals.map((s) => s.text)).toEqual(['Faux leather', 'Black']);
    expect(validateCard(raw, new Set(['S1', 'S2']), false, 'm').signals.map((s) => s.text)).toEqual(['Faux leather']);
  });
});

describe('validateVerdict', () => {
  const items: VerdictRequest['items'] = [
    { garmentKey: 'zara:1', title: 'Jacket', store: 'zara', card: card([['S1'], ['IMG']]) },
    { garmentKey: 'hm:2', title: 'Blazer', store: 'hm', card: card([['S2']]) },
  ];

  it('maps the letter to the garment key and keeps only real citations', () => {
    const verdict = validateVerdict(
      {
        pick: 'B',
        headline: 'Blazer',
        reasons: [
          { text: 'Real', sources: ['B:S2'] },
          { text: 'Wrong item', sources: ['A:S2'] },
          { text: 'Malformed', sources: ['S2'] },
        ],
        tradeoffs: [],
      },
      items,
      'm',
    );
    expect(verdict.pick).toBe('hm:2');
    expect(verdict.reasons.map((r) => r.text)).toEqual(['Real']);
  });

  it('picks nothing when no reason survives validation', () => {
    const verdict = validateVerdict({ pick: 'A', headline: 'Jacket', reasons: [{ text: 'x', sources: ['A:S7'] }], tradeoffs: [] }, items, 'm');
    expect(verdict).toMatchObject({ pick: null, reasons: [] });
  });
});

describe('CardService', () => {
  const request: CardRequest = {
    garmentKey: 'zara:03046272:800',
    title: 'Biker jacket',
    store: 'zara',
    snippets: [{ id: 'S1', text: 'Faux leather biker jacket with zip pockets.' }],
  };

  async function setup() {
    const memory = createMemoryStore();
    const generator: CardGenerator = createMockGenerator();
    const cardSpy = vi.spyOn(generator, 'card');
    const service = new CardService({ store: memory.store, generator });
    const install = await memory.store.createInstall({ tokenHash: 'h', consentVersion: 'v', liveRemaining: 0 });
    return { memory, cardSpy, service, install, generator };
  }

  it('generates a card once per content and serves repeats from the cache', async () => {
    const { service, install, cardSpy } = await setup();
    const first = await service.card(install, request);
    const again = await service.card(install, request);
    expect(again).toEqual(first);
    expect(cardSpy).toHaveBeenCalledTimes(1);
    await service.card(install, { ...request, snippets: [{ id: 'S1', text: 'Changed text' }] });
    expect(cardSpy).toHaveBeenCalledTimes(2);
  });

  it('passes the garment photo (a signed link) only when that garment was uploaded', async () => {
    const { service, install, cardSpy, memory } = await setup();
    await service.card(install, request);
    expect(cardSpy.mock.calls[0]?.[0].imageUrl).toBeUndefined();

    await memory.store.putObject('garments/x/a.jpg', new Uint8Array([1]), 'image/jpeg');
    await memory.store.upsertGarmentImage({
      installId: install.id,
      garmentKey: 'hm:1232584036',
      title: 'Blazer',
      storagePath: 'garments/x/a.jpg',
      clothsyImageId: 'img_1',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    await service.card(install, { ...request, garmentKey: 'hm:1232584036' });
    expect(cardSpy.mock.calls[1]?.[0].imageUrl).toBe('memory://garments/x/a.jpg');
  });
});
