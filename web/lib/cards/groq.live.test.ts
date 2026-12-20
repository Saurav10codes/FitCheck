// Live check of the Groq card and verdict calls. Skipped unless GROQ_LIVE=1:
//   GROQ_LIVE=1 pnpm --filter web exec vitest run lib/cards/groq.live.test.ts
// Sends product text and the test garment image only (no shopper photo).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGroqGenerator } from './generator';

describe.skipIf(!process.env.GROQ_LIVE)('Groq live', () => {
  process.loadEnvFile(new URL('../../.env.local', import.meta.url).pathname);
  const generator = createGroqGenerator(process.env.GROQ_API_KEY ?? '', process.env.GROQ_MODEL ?? 'qwen/qwen3.8-27b');
  const garment = `data:image/jpeg;base64,${readFileSync(new URL('../../scripts/fixtures/garment.jpg', import.meta.url)).toString('base64')}`;

  const zara = {
    garmentKey: 'zara:03046272:800',
    title: 'SHORT LEATHER EFFECT BIKER JACKET',
    store: 'zara',
    snippets: [
      { id: 'S1', text: 'Model height: 177 cm' },
      { id: 'S2', text: 'Biker-style jacket featuring a regular collar, long sleeves with zip cuffs and shoulder tabs.' },
      { id: 'S3', text: 'Front zip pockets, belted hem and crossover zip fastening at the front.' },
    ],
  };
  const hm = {
    garmentKey: 'hm:1232584036',
    title: 'Double-breasted blazer',
    store: 'hm',
    price: '3999',
    currency: 'INR',
    snippets: [
      { id: 'S1', text: 'Slightly longer, double-breasted blazer with notch lapels and buttons at the front.' },
      { id: 'S2', text: 'Shoulder pads, long sleeves and jetted front pockets with a flap. Lined.' },
      { id: 'S3', text: 'Free returns within 30 days.' },
    ],
  };

  it('writes cited cards and a verdict', { timeout: 120_000 }, async () => {
    const started = performance.now();
    const zaraCard = await generator.card({ ...zara, imageUrl: garment });
    const hmCard = await generator.card(hm);
    console.log('card ms', Math.round(performance.now() - started));
    console.log(JSON.stringify({ zaraCard, hmCard }, null, 2));
    expect(zaraCard.signals.length).toBeGreaterThan(0);
    expect(hmCard.signals.length).toBeGreaterThan(0);

    const verdict = await generator.verdict(
      [
        { ...zara, card: zaraCard },
        { ...hm, card: hmCard },
      ],
    );
    console.log(JSON.stringify(verdict, null, 2));
    expect(verdict.headline.length).toBeGreaterThan(0);
  });
});
