// @vitest-environment happy-dom
import { snippet as snippetSchema } from '@fitcheck/shared/contract';
import { describe, expect, it } from 'vitest';
import type { Product } from './adapters';
import { collectSnippets } from './snippets';

const product: Product = {
  store: 'zara',
  productId: '03046272',
  title: 'Biker jacket',
  url: 'https://www.zara.com/in/en/jacket-p03046272.html',
  images: ['https://static.zara.net/a.jpg'],
  garmentKey: 'zara:03046272',
};

const page = (body: string) =>
  new DOMParser().parseFromString(
    `<head><script type="application/ld+json">${JSON.stringify({
      '@type': 'Product',
      sku: '03046272',
      name: 'Biker jacket',
      description: 'Biker-style jacket with a regular collar and zip cuffs.',
    })}</script><meta property="og:description" content="Model height: 177 cm. Biker-style jacket."></head><body>${body}</body>`,
    'text/html',
  );

describe('collectSnippets', () => {
  it('numbers the description, og:description, fact lines and the page price', () => {
    const doc = page(`
      <nav><li>Free shipping on orders over ₹2,990</li></nav>
      <section>
        <h2>Composition, care &amp; origin</h2>
        <div class="accordion" hidden><p>Outer shell: 100% polyester. Lining: 100% cotton.</p></div>
        <ul><li>Machine wash at max. 30ºC</li><li>Do not tumble dry</li><li>Size M</li></ul>
        <span class="price">₹ 4,990</span>
      </section>
      <footer><p>Returns are free within 30 days.</p></footer>`);
    const snippets = collectSnippets(doc, product);
    expect(snippets.map((s) => s.text)).toEqual([
      'Biker-style jacket with a regular collar and zip cuffs.',
      'Model height: 177 cm. Biker-style jacket.',
      'Composition, care & origin',
      'Outer shell: 100% polyester. Lining: 100% cotton.',
      'Machine wash at max. 30ºC',
      'Do not tumble dry',
      'Price: ₹ 4,990',
    ]);
    expect(snippets.map((s) => s.id)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']);
    for (const s of snippets) expect(snippetSchema.safeParse(s).success).toBe(true);
  });

  it('skips the page price when JSON-LD already gave one, and stays within the limits', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `<p>Line ${i}: 100% cotton jersey fabric, regular fit.</p>`).join('');
    const snippets = collectSnippets(page(`<span>₹ 999</span>${lines}`), { ...product, price: '999', currency: 'INR' });
    expect(snippets.length).toBeLessThanOrEqual(30);
    expect(snippets.some((s) => s.text.startsWith('Price:'))).toBe(false);
  });
});
