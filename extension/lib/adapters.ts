import {
  collectImageCandidates,
  dedupeCandidates,
  findJsonLdProducts,
  type ImageCandidate,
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

function garmentKey(store: string, productId: string, color?: string): string {
  const clean = (value: string, max: number) => value.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, max);
  return color ? `${store}:${clean(productId, 100)}:${clean(color, 60)}` : `${store}:${clean(productId, 100)}`;
}
