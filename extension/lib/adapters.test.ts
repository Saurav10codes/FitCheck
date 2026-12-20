// @vitest-environment happy-dom
import { garmentKey as garmentKeySchema } from '@fitcheck/shared/contract';
import { describe, expect, it } from 'vitest';
import { detectProduct, garmentKeyFor } from './adapters';
import { dedupeCandidates, imageIdentity } from './detect';

const page = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

// Shapes taken from the Day 1 spike reports (docs/day1-spikes.md).
const ZARA_URL = 'https://www.zara.com/in/en/cropped-leather-effect-biker-jacket-p03046272.html?v1=595371066';
const zaraImage = (view: string) =>
  `https://static.zara.net/assets/public/ef1d/16d8/x/y/03046272800-${view}/03046272800-${view}.jpg?ts=1789569802577&w=1920`;
const zaraPage = page(
  jsonLd({
    '@type': 'Product',
    name: 'SHORT LEATHER EFFECT BIKER JACKET',
    sku: '03046272',
    brand: 'ZARA',
    image: [zaraImage('p'), zaraImage('a1'), zaraImage('e1')],
  }) + `<meta property="og:image" content="${zaraImage('p').replace('w=1920', 'w=560')}">`,
);

const HM_URL = 'https://www2.hm.com/en_in/productpage.1232584036.html';
const hmAsset = (hash: string, width: number) => `https://image.hm.com/assets/hm/${hash}.jpg?imwidth=${width}`;
const hmPage = page(
  jsonLd({ '@type': 'Product', name: 'Double-breasted blazer', sku: '1232584', brand: 'H&M' }) +
    `<meta property="og:image" content="${hmAsset('cd/82/main', 1260)}">` +
    `<img srcset="${hmAsset('cd/82/main', 1260)} 1260w, ${hmAsset('cd/82/main', 2160)} 2160w">` +
    `<img srcset="${hmAsset('65/5f/back', 2160)} 2160w">` +
    '<img src="https://www2.hm.com/content/dam/banner.jpg" width="1400">',
);

describe('detectProduct', () => {
  it('reads a Zara product: JSON-LD images first, colour from the image name', () => {
    const product = detectProduct(zaraPage, ZARA_URL);
    expect(product).toMatchObject({
      store: 'zara',
      productId: '03046272',
      color: '800',
      title: 'SHORT LEATHER EFFECT BIKER JACKET',
      garmentKey: 'zara:03046272:800',
    });
    expect(product?.images[0]).toBe(zaraImage('p'));
    // og:image is the same picture at 560 px: de-duplicated, keeping the 1920 px variant.
    expect(product?.images).toHaveLength(3);
  });

  it('reads an H&M product: colour-specific article id, og:image first at its widest variant, banners dropped', () => {
    const product = detectProduct(hmPage, HM_URL);
    expect(product).toMatchObject({ store: 'hm', productId: '1232584036', garmentKey: 'hm:1232584036' });
    expect(product?.images).toEqual([hmAsset('cd/82/main', 2160), hmAsset('65/5f/back', 2160)]);
  });

  it('falls back to JSON-LD for other stores and drops the CDN-cropped duplicate (Myntra)', () => {
    const image = 'https://assets.myntassets.com/h_1440,q_100,w_1080/v1/assets/images/2025/JANUARY/9/shirt.jpg';
    const doc = page(
      jsonLd({ '@type': 'Product', name: 'Arrow slim fit shirt', sku: '32262367', image, offers: { price: '959', priceCurrency: 'INR' } }) +
        '<meta property="og:image" content="https://assets.myntassets.com/h_200,w_200,c_fill,g_auto/h_1440,q_75,w_1080/v1/assets/images/2025/JANUARY/9/shirt.jpg">' +
        '<img src="https://constant.myntassets.com/web/assets/img/nav-banner.png" width="1028">',
    );
    const product = detectProduct(doc, 'https://www.myntra.com/shirts/arrow/arrow-slim-fit-shirt/32262367/buy');
    expect(product).toMatchObject({ store: 'myntra', garmentKey: 'myntra:32262367', price: '959', currency: 'INR' });
    expect(product?.images).toEqual([image]);
  });

  it('reads a Uniqlo product: colour from the URL, photos in that colour first', () => {
    const sub = (n: number) => `https://image.uniqlo.com/UQ/ST3/AsianCommon/imagesgoods/487603/sub/goods_487603_sub${n}_3x4.jpg`;
    const inColour = (code: string) => `https://image.uniqlo.com/UQ/ST3/in/imagesgoods/487603/item/ingoods_${code}_487603_3x4.jpg`;
    const html = (ogColour: string, galleryColour: string) =>
      page(
        jsonLd({ '@type': 'Product', name: 'Windproof Fleece Hoodie', sku: 'E487603-000', image: [sub(14), sub(15)] }) +
          `<meta property="og:image" content="${inColour(ogColour)}">` +
          `<img src="${inColour(galleryColour)}" width="1000">`,
      );
    const url = (code: string) => `https://www.uniqlo.com/in/en/products/E487603-000/00?colorDisplayCode=${code}`;

    const product = detectProduct(html('39', '39'), url('39'));
    expect(product).toMatchObject({ store: 'uniqlo', color: '39', garmentKey: 'uniqlo:E487603-000:39' });
    expect(product?.images[0]).toBe(inColour('39'));

    // After an in-page colour switch og:image can still show the old colour: the matching photo wins.
    expect(detectProduct(html('39', '09'), url('09'))?.images[0]).toBe(inColour('09'));

    // The real page (manual test step 12): no sized gallery images and a stale og:image.
    const bare = (extra = '') =>
      page(
        jsonLd({ '@type': 'Product', name: 'Windproof Fleece Hoodie', sku: 'E487603-000', image: [sub(14)] }) +
          `<meta property="og:image" content="${inColour('39')}">${extra}`,
      );
    // An unsized or lazy image in the selected colour is found by the wider scan…
    expect(detectProduct(bare(`<img data-src="${inColour('09')}">`), url('09'))?.images[0]).toBe(inColour('09'));
    // Captured from the live page after switching from colour 38 to 07 (manual test step 12):
    // og:image still says 38, colour swatches (/chip/) also carry the colour, the photo is a 400 px variant.
    const base = 'https://image.uniqlo.com/UQ/ST3';
    const live = page(
      jsonLd({
        '@context': 'https://schema.org',
        '@graph': [{ '@type': 'BreadcrumbList' }, { '@type': 'Product', name: 'Supima Cotton T-Shirt', sku: 'E457517-000' }],
      }) +
        `<meta property="og:image" content="${base}/in/imagesgoods/457517/item/ingoods_38_457517_3x4.jpg">` +
        ['38', '00', '07', '08'].map((c) => `<img src="${base}/AsianCommon/imagesgoods/457517/chip/goods_${c}_457517_chip.jpg">`).join('') +
        `<img src="${base}/in/imagesgoods/457517/item/ingoods_07_457517_3x4.jpg?width=400">` +
        `<img src="${base}/in/imagesgoods/457517/sub/ingoods_457517_sub3_3x4.jpg?width=400">`,
    );
    const switched = detectProduct(live, 'https://www.uniqlo.com/in/en/products/E457517-000/00?colorDisplayCode=07&sizeDisplayCode=005');
    expect(switched?.garmentKey).toBe('uniqlo:E457517-000:07');
    expect(switched?.images[0]).toBe(`${base}/in/imagesgoods/457517/item/ingoods_07_457517_3x4.jpg`);
    expect(switched?.images.some((u) => u.includes('/chip/') || u.includes('_38_'))).toBe(false);

    // …and with none on the page, the photo URL is derived from Uniqlo's naming pattern.
    expect(detectProduct(bare(), url('09'))).toMatchObject({ garmentKey: 'uniqlo:E487603-000:09', images: [inColour('09'), sub(14)] });
  });

  it('ignores pages without a JSON-LD Product (category, search and home pages)', () => {
    const doc = page('<meta property="og:image" content="https://static.zara.net/logo.png">');
    expect(detectProduct(doc, 'https://www.zara.com/in/en/woman-new-in-l1180.html')).toBeNull();
  });

  it('ignores stale JSON-LD whose SKU is not in the URL', () => {
    expect(detectProduct(zaraPage, 'https://www.zara.com/in/en/linen-shirt-p09999999.html')).toBeNull();
  });

  it('always builds garment keys the API accepts', () => {
    for (const [doc, url] of [
      [zaraPage, ZARA_URL],
      [hmPage, HM_URL],
    ] as const) {
      expect(garmentKeySchema.safeParse(detectProduct(doc, url)?.garmentKey).success).toBe(true);
    }
  });
});

describe('garmentKeyFor', () => {
  it('gives every other photo of a product its own valid key, stable across size variants', () => {
    const zara = detectProduct(zaraPage, ZARA_URL)!;
    const hm = detectProduct(hmPage, HM_URL)!;
    expect(garmentKeyFor(zara, zara.images[0]!)).toBe('zara:03046272:800');

    const back = garmentKeyFor(zara, zaraImage('a1'));
    expect(back).toMatch(/^zara:03046272:800\.[0-9a-f]{8}$/);
    expect(back).not.toBe(garmentKeyFor(zara, zaraImage('e1')));
    expect(garmentKeyFor(zara, zaraImage('a1').replace('w=1920', 'w=560'))).toBe(back);

    const hmBack = garmentKeyFor(hm, hm.images[1]!);
    expect(hmBack).toMatch(/^hm:1232584036:img\.[0-9a-f]{8}$/);
    for (const key of [back, hmBack]) expect(garmentKeySchema.safeParse(key).success).toBe(true);
  });
});

describe('imageIdentity', () => {
  it('ignores size params and CDN transform segments', () => {
    expect(imageIdentity('https://image.hm.com/a.jpg?imwidth=1260')).toBe(imageIdentity('https://image.hm.com/a.jpg?imwidth=2160'));
    expect(imageIdentity('https://static.zara.net/a.jpg?ts=1&w=560')).toBe('static.zara.net/a.jpg');
    expect(imageIdentity('https://assets.myntassets.com/h_200,w_200,c_fill/v1/a.jpg')).toBe('assets.myntassets.com/v1/a.jpg');
    expect(imageIdentity('https://x.test/a.jpg?color=red')).not.toBe(imageIdentity('https://x.test/a.jpg?color=blue'));
  });

  it('dedupes keeping the first position and the widest URL', () => {
    const kept = dedupeCandidates([
      { url: 'https://h.test/a.jpg?imwidth=500', host: 'h.test', source: 'og' },
      { url: 'https://h.test/b.jpg?imwidth=900', host: 'h.test', source: 'img', width: 900 },
      { url: 'https://h.test/a.jpg?imwidth=2000', host: 'h.test', source: 'img', width: 2000 },
    ]);
    expect(kept.map((c) => c.url)).toEqual(['https://h.test/a.jpg?imwidth=2000', 'https://h.test/b.jpg?imwidth=900']);
  });
});
