import type { Snippet } from '@fitcheck/shared/contract';
import {
  collectImageCandidates,
  dedupeCandidates,
  findJsonLdProducts,
  type ImageCandidate,
  imageIdentity,
  parseSrcset,
  type JsonLdProduct,
  readOpenGraph,
  storeFromHost,
} from './detect';

export interface Product {
  /** Known store id (zara, hm, …) or a name derived from the host for other sites. */
  store: string;
  productId: string;
  color?: string;
  title: string;
  price?: string;
  currency?: string;
  url: string;
  /** Garment photos, best try-on input first, one per picture. */
  images: string[];
  /** `store:productId[:colour]`, the cache key for this garment (shared contract). */
  garmentKey: string;
  /** Product-page facts for the Decision Card, read when the shopper presses Try on. */
  snippets?: Snippet[];
}

/**
 * The product on this page, or null when it isn't a product page.
 * Rules from the Day 1 spikes (docs/day1-spikes.md, "Findings for the store adapters").
 */
export function detectProduct(doc: Document, pageUrl: string): Product | null {
  const url = new URL(pageUrl);
  // 1. A product page has a JSON-LD Product (og:type is unreliable: H&M and Myntra say "website").
  const product = findJsonLdProducts(doc).find((p) => p.sku && p.name);
  if (!product?.sku || !product.name) return null;
  // 2. The URL always contains the SKU; when it doesn't, the JSON-LD is stale after in-page navigation.
  if (!decodeURIComponent(url.pathname + url.search).toLowerCase().includes(product.sku.toLowerCase())) return null;

  const og = readOpenGraph(doc);
  const gallery = collectImageCandidates(doc, pageUrl).filter((c) => c.source === 'img' || c.source === 'picture');
  const fromJsonLd = product.images.map((image) => candidate(image, 'jsonld', pageUrl));
  const fromOg = og['og:image'] ? [candidate(og['og:image'], 'og', pageUrl)] : [];
  const store = storeFromHost(url.hostname) ?? storeNameFromHost(url.hostname);

  let productId = product.sku;
  let color = product.color;
  let ordered: Array<ImageCandidate | null>;
  switch (store) {
    case 'zara': {
      // Zara image names are <sku><3-digit colour>-<view>, e.g. 03046272800-p.jpg.
      color = product.images.map((image) => new RegExp(`${product.sku}(\\d{3})-`).exec(image)?.[1]).find(Boolean);
      ordered = [...fromJsonLd, ...fromOg, ...gallery];
      break;
    }
    case 'hm': {
      // H&M URLs carry the colour-specific article number (productpage.1232584036.html); JSON-LD has no images.
      productId = /productpage\.(\d+)\.html/.exec(url.pathname)?.[1] ?? product.sku;
      color = undefined;
      ordered = [...fromOg, ...gallery];
      break;
    }
    case 'uniqlo': {
      // The URL carries the selected colour (colorDisplayCode=39) and image names contain it
      // (ingoods_39_487603_3x4.jpg). Prefer those, so a colour switch never keeps the old colour's photo.
      color = url.searchParams.get('colorDisplayCode') ?? undefined;
      const number = /\d{6}/.exec(product.sku)?.[0];
      const all = [...fromOg, ...fromJsonLd, ...gallery];
      const inColour = (c: ImageCandidate | null) => !!c && !!color && !!number && c.url.includes(`_${color}_${number}`);
      // Photos of other colours would try on the wrong colour: drop them, keep colour-neutral shots.
      const otherColour = (c: ImageCandidate | null) =>
        !!c && !!number && new RegExp(`_\\d{2,3}_${number}`).test(c.url) && !inColour(c);
      const colourShots = color && number ? uniqloColourShots(doc, pageUrl, color, number, og['og:image']) : [];
      ordered = [...colourShots, ...all.filter(inColour), ...all.filter((c) => !inColour(c) && !otherColour(c))];
      break;
    }
    case 'myntra':
      // Every colour has its own product id, and JSON-LD carries the main photo and the price.
      ordered = [...fromJsonLd, ...fromOg, ...gallery];
      break;
    default:
      ordered = [...fromJsonLd, ...fromOg, ...gallery];
  }

  const images = productImages(ordered.filter((c): c is ImageCandidate => c !== null));
  if (images.length === 0) return null;
  return {
    store,
    productId,
    color,
    title: product.name.slice(0, 120),
    ...price(product, og),
    url: pageUrl,
    images,
    garmentKey: garmentKey(store, productId, color),
  };
}

function candidate(raw: string, source: ImageCandidate['source'], pageUrl: string): ImageCandidate | null {
  try {
    const url = new URL(raw, pageUrl);
    return { url: url.href, host: url.hostname, source };
  } catch {
    return null;
  }
}

/**
 * Photos of the selected Uniqlo colour. Uniqlo names them `<region>goods_<colour>_<number>_3x4.jpg`.
 * Its gallery exposes no sized <img> to the generic scan, so look at every image URL on the page; failing
 * that, swap the colour into og:image, which keeps showing the previous colour after an in-page switch.
 */
function uniqloColourShots(doc: Document, pageUrl: string, color: string, number: string, ogImage?: string): ImageCandidate[] {
  const marker = `_${color}_${number}`;
  const urls = new Set<string>();
  for (const el of doc.querySelectorAll('img, source')) {
    const srcset = el.getAttribute('srcset') ?? el.getAttribute('data-srcset') ?? '';
    const found = [el.getAttribute('src'), el.getAttribute('data-src'), ...parseSrcset(srcset).map((entry) => entry.url)];
    for (const url of found) {
      // Colour swatches (/chip/) carry the colour marker too, but they're tiny squares of fabric.
      if (url?.includes(marker) && !url.includes('/chip/')) urls.add(fullSize(url, pageUrl));
    }
  }
  if (urls.size === 0 && ogImage) {
    const swapped = ogImage.replace(new RegExp(`(goods_)\\d{2,3}(_${number})`), `$1${color}$2`);
    if (swapped !== ogImage) urls.add(swapped);
  }
  // The main photo (/item/) before detail shots.
  const sorted = [...urls].sort((a, b) => Number(b.includes('/item/')) - Number(a.includes('/item/')));
  return sorted.map((url) => candidate(url, 'img', pageUrl)).filter((c): c is ImageCandidate => c !== null);
}

/** Uniqlo serves gallery photos at `?width=400`; without the parameter it serves the full-size photo. */
function fullSize(raw: string, pageUrl: string): string {
  try {
    const url = new URL(raw, pageUrl);
    url.searchParams.delete('width');
    return url.href;
  } catch {
    return raw;
  }
}

/** One URL per picture; gallery images must come from the product images' host (drops banners and logos). */
function productImages(ordered: ImageCandidate[]): string[] {
  const productHost = ordered.find((c) => c.source === 'jsonld' || c.source === 'og')?.host;
  const kept = productHost ? ordered.filter((c) => c.host === productHost) : ordered;
  return dedupeCandidates(kept).map((c) => c.url);
}

function price(product: JsonLdProduct, og: Record<string, string>): { price?: string; currency?: string } {
  const amount = product.price ?? og['product:price:amount'];
  const currency = product.currency ?? og['product:price:currency'];
  return amount ? { price: amount, currency } : {};
}

function storeNameFromHost(hostname: string): string {
  const name = hostname.replace(/^www\d*\./, '').split('.')[0] ?? 'store';
  return name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'store';
}

/**
 * The cache key for trying on `product` with one of its photos. The default photo uses the product key;
 * any other photo gets its own key, so the server never mixes up results from different photos.
 */
export function garmentKeyFor(product: Product, imageUrl: string): string {
  if (imageUrl === product.images[0]) return product.garmentKey;
  const photo = fnv1a(imageIdentity(imageUrl));
  return product.color ? `${product.garmentKey}.${photo}` : `${product.garmentKey}:img.${photo}`;
}

function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function garmentKey(store: string, productId: string, color?: string): string {
  const clean = (value: string, max: number) => value.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, max);
  return color ? `${store}:${clean(productId, 100)}:${clean(color, 60)}` : `${store}:${clean(productId, 100)}`;
}
