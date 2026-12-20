import type { Snippet } from '@fitcheck/shared/contract';
import type { Product } from './adapters';
import { findJsonLdProducts, readOpenGraph } from './detect';

const MAX_SNIPPETS = 30;
const MAX_CHARS = 6_000;
const MIN_LENGTH = 12;
const MAX_LENGTH = 380;

/** Words that mark a line of page text as a product fact worth citing. */
const FACT = new RegExp(
  '\\b(' +
    [
      'composition', 'materials?', 'fabric', 'cotton', 'polyester', 'viscose', 'linen', 'wool', 'cashmere', 'silk',
      'elastane', 'spandex', 'lycra', 'nylon', 'polyamide', 'acrylic', 'leather', 'denim', 'lining', 'lined',
      'care', 'machine wash', 'hand wash', 'wash', 'tumble', 'iron', 'dry clean', 'bleach',
      'fit', 'slim', 'oversized', 'relaxed', 'model is', 'model wears', 'model height', 'wearing size',
      'length', 'sleeves?', 'rise', 'waist', 'stretch', 'returns?', 'exchange', 'refund', 'delivery', 'shipping',
    ].join('|') +
    ')\\b',
  'i',
);
const PRICE = /^(?:₹|Rs\.?|INR|\$|€|£)\s?\d[\d,]*(?:\.\d{2})?$/;

const clean = (text: string | null | undefined) => text?.replace(/\s+/g, ' ').trim() ?? '';

/**
 * Product facts from the page, numbered S1… for the Decision Card: the description, then short blocks
 * of page text that state a fact (composition, care, fit, returns), and the price when JSON-LD lacks it.
 * Collapsed accordion text counts (it is on the page); navigation, header and footer don't.
 */
export function collectSnippets(doc: Document, product: Product): Snippet[] {
  const texts: string[] = [];
  const add = (raw: string | null | undefined) => {
    const text = clean(raw);
    if (text.length >= MIN_LENGTH && !texts.includes(text)) texts.push(text.slice(0, MAX_LENGTH));
  };

  const jsonLd = findJsonLdProducts(doc).find((p) => p.sku && product.productId.includes(p.sku)) ?? findJsonLdProducts(doc)[0];
  add(jsonLd?.description);
  add(readOpenGraph(doc)['og:description']);

  let price: string | undefined;
  for (const el of doc.querySelectorAll('p, li, dd, dt, span, div, td, h2, h3, strong')) {
    if (el.closest('nav, header, footer, script, style, noscript')) continue;
    // Innermost text blocks only, so a section and its paragraphs aren't each repeated.
    if (el.querySelector('p, li, div')) continue;
    const text = clean(el.textContent);
    if (!product.price && !price && PRICE.test(text)) price = text;
    if (text.length >= MIN_LENGTH && text.length <= MAX_LENGTH && FACT.test(text)) add(text);
    if (texts.length >= MAX_SNIPPETS) break;
  }
  if (price) texts.push(`Price: ${price}`);

  const kept: string[] = [];
  let total = 0;
  for (const text of texts) {
    if (total + text.length > MAX_CHARS || kept.length >= MAX_SNIPPETS) break;
    kept.push(text);
    total += text.length;
  }
  return kept.map((text, i) => ({ id: `S${i + 1}`, text }));
}
