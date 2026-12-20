// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  collectImageCandidates,
  findJsonLdProducts,
  largestSrcsetEntry,
  parseSrcset,
  readOpenGraph,
  storeFromHost,
} from './detect';

const page = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe('storeFromHost', () => {
  it('maps regional store hosts and rejects lookalikes', () => {
    expect(storeFromHost('www.zara.com')).toBe('zara');
    expect(storeFromHost('www2.hm.com')).toBe('hm');
    expect(storeFromHost('www.myntra.com')).toBe('myntra');
    expect(storeFromHost('www.uniqlo.com')).toBe('uniqlo');
    expect(storeFromHost('notzara.com')).toBeNull();
    expect(storeFromHost('zara.com.example.net')).toBeNull();
  });
});

describe('parseSrcset', () => {
  it('reads width and density descriptors, with or without spaces after commas', () => {
    expect(parseSrcset('a.jpg 480w, b.jpg 1080w')).toEqual([
      { url: 'a.jpg', width: 480 },
      { url: 'b.jpg', width: 1080 },
    ]);
    expect(parseSrcset('a.jpg 1x,b.jpg 2x')).toEqual([
      { url: 'a.jpg', density: 1 },
      { url: 'b.jpg', density: 2 },
    ]);
  });

  it('keeps commas inside URLs, as image CDN transforms use them', () => {
    expect(parseSrcset('https://cdn.test/w_400,h_600/a.jpg 400w, https://cdn.test/w_800,h_1200/a.jpg 800w')).toEqual([
      { url: 'https://cdn.test/w_400,h_600/a.jpg', width: 400 },
      { url: 'https://cdn.test/w_800,h_1200/a.jpg', width: 800 },
    ]);
  });

  it('accepts entries without a descriptor', () => {
    expect(parseSrcset('only.jpg')).toEqual([{ url: 'only.jpg' }]);
    expect(parseSrcset('a.jpg, b.jpg 2x')).toEqual([{ url: 'a.jpg' }, { url: 'b.jpg', density: 2 }]);
  });
});

describe('largestSrcsetEntry', () => {
  it('picks the widest or densest entry', () => {
    expect(largestSrcsetEntry('s.jpg 300w, l.jpg 1500w, m.jpg 750w')?.url).toBe('l.jpg');
    expect(largestSrcsetEntry('a.jpg 1x, b.jpg 3x, c.jpg 2x')?.url).toBe('b.jpg');
    expect(largestSrcsetEntry('')).toBeUndefined();
  });
});

describe('findJsonLdProducts', () => {
  it('reads a Product with brand, offer and image objects', () => {
    const doc = page(
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Linen shirt',
        sku: 'SKU-1',
        color: 'Ecru',
        brand: { '@type': 'Brand', name: 'Zara' },
        image: [{ '@type': 'ImageObject', url: 'https://static.zara.net/a.jpg' }, 'https://static.zara.net/b.jpg'],
        offers: { '@type': 'Offer', price: 39.95, priceCurrency: 'EUR' },
      }),
    );
    expect(findJsonLdProducts(doc)).toEqual([
      {
        name: 'Linen shirt',
        sku: 'SKU-1',
        color: 'Ecru',
        brand: 'Zara',
        price: '39.95',
        currency: 'EUR',
        images: ['https://static.zara.net/a.jpg', 'https://static.zara.net/b.jpg'],
      },
    ]);
  });

  it('finds products in @graph and arrays, reads ProductGroup, and skips broken blocks', () => {
    const doc = page(
      '<script type="application/ld+json">{not json</script>' +
        jsonLd({ '@graph': [{ '@type': 'BreadcrumbList' }, { '@type': ['Product'], name: 'Tee', image: 'https://x.test/t.jpg' }] }) +
        jsonLd([
          {
            '@type': 'ProductGroup',
            name: 'Jeans',
            productGroupID: 'G1',
            offers: [{ '@type': 'AggregateOffer', lowPrice: '49', priceCurrency: 'INR' }],
          },
        ]),
    );
    expect(findJsonLdProducts(doc).map((p) => [p.name, p.sku, p.price, p.currency])).toEqual([
      ['Tee', undefined, undefined, undefined],
      ['Jeans', 'G1', '49', 'INR'],
    ]);
  });
});

describe('readOpenGraph', () => {
  it('keeps the first og: or product: value for each key', () => {
    const doc = page(
      '<meta property="og:title" content="Shirt"><meta property="og:title" content="Duplicate">' +
        '<meta property="product:price:amount" content="20"><meta name="description" content="ignored">',
    );
    expect(readOpenGraph(doc)).toEqual({ 'og:title': 'Shirt', 'product:price:amount': '20' });
  });
});

describe('collectImageCandidates', () => {
  it('puts structured data first, then the widest gallery images, and drops junk', () => {
    const doc = page(
      jsonLd({ '@type': 'Product', name: 'Shirt', image: '//static.zara.net/main.jpg' }) +
        '<meta property="og:image" content="https://static.zara.net/main.jpg">' +
        '<img src="data:image/gif;base64,R0lGOD" data-src="/lazy.jpg" width="900">' +
        '<img srcset="/s.jpg 300w, /l.jpg 1200w" src="/s.jpg">' +
        '<img src="/tiny.jpg" width="120">' +
        '<img src="/logo.svg" width="800">' +
        '<picture><source srcset="/p.webp 1000w"><img src="/p.jpg"></picture>',
    );
    const found = collectImageCandidates(doc, 'https://www.zara.com/in/en/shirt-p1.html').map((c) => [
      c.url,
      c.source,
      c.width,
    ]);
    expect(found).toEqual([
      ['https://static.zara.net/main.jpg', 'jsonld', undefined],
      ['https://www.zara.com/l.jpg', 'img', 1200],
      ['https://www.zara.com/p.webp', 'picture', 1000],
      ['https://www.zara.com/lazy.jpg', 'img', 900],
    ]);
  });
});
