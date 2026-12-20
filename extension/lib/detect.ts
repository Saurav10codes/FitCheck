export type Store = 'zara' | 'hm' | 'myntra' | 'uniqlo';

export interface JsonLdProduct {
  name?: string;
  description?: string;
  sku?: string;
  color?: string;
  brand?: string;
  price?: string;
  currency?: string;
  images: string[];
}

export interface ImageCandidate {
  url: string;
  host: string;
  /** Best-known pixel width: srcset descriptor, width attribute or natural size. */
  width?: number;
  source: 'jsonld' | 'og' | 'picture' | 'img';
}

export interface SrcsetEntry {
  url: string;
  width?: number;
  density?: number;
}

type JsonObject = Record<string, unknown>;

const STORE_BY_HOST: Array<[RegExp, Store]> = [
  [/(^|\.)zara\.com$/, 'zara'],
  [/(^|\.)hm\.com$/, 'hm'],
  [/(^|\.)myntra\.com$/, 'myntra'],
  [/(^|\.)uniqlo\.com$/, 'uniqlo'],
];

export function storeFromHost(hostname: string): Store | null {
  for (const [pattern, store] of STORE_BY_HOST) {
    if (pattern.test(hostname)) return store;
  }
  return null;
}

/** Every schema.org Product or ProductGroup found in the page's JSON-LD blocks. */
export function findJsonLdProducts(doc: Document): JsonLdProduct[] {
  const products: JsonLdProduct[] = [];
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(script.textContent ?? '');
    } catch {
      continue;
    }
    for (const node of flattenJsonLd(data)) {
      if (isProductType(node['@type'])) products.push(toProduct(node));
    }
  }
  return products;
}

export function readOpenGraph(doc: Document): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const meta of doc.querySelectorAll('meta[property^="og:"], meta[property^="product:"]')) {
    const key = meta.getAttribute('property');
    const value = meta.getAttribute('content');
    if (key && value && !(key in tags)) tags[key] = value;
  }
  return tags;
}

/** Parses a srcset attribute per the HTML spec: URLs may contain commas, descriptors are `Nw` or `Nx`. */
export function parseSrcset(srcset: string): SrcsetEntry[] {
  const entries: SrcsetEntry[] = [];
  let i = 0;
  while (i < srcset.length) {
    while (i < srcset.length && /[\s,]/.test(srcset.charAt(i))) i++;
    if (i >= srcset.length) break;

    let start = i;
    while (i < srcset.length && !/\s/.test(srcset.charAt(i))) i++;
    let url = srcset.slice(start, i);
    let descriptor = '';
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
    } else {
      start = i;
      while (i < srcset.length && srcset.charAt(i) !== ',') i++;
      descriptor = srcset.slice(start, i).trim();
    }

    const entry: SrcsetEntry = { url };
    const match = /^(\d+(?:\.\d+)?)([wx])$/.exec(descriptor);
    if (match?.[2] === 'w') entry.width = Number(match[1]);
    if (match?.[2] === 'x') entry.density = Number(match[1]);
    entries.push(entry);
  }
  return entries;
}

export function largestSrcsetEntry(srcset: string): SrcsetEntry | undefined {
  const rank = (entry: SrcsetEntry) => entry.width ?? entry.density ?? 1;
  let best: SrcsetEntry | undefined;
  for (const entry of parseSrcset(srcset)) {
    if (!best || rank(entry) > rank(best)) best = entry;
  }
  return best;
}

/**
 * Garment image candidates, best first: JSON-LD images, then og:image, then gallery images
 * at least `minWidth` px wide (largest srcset entry wins; lazy-load placeholders are skipped).
 */
export function collectImageCandidates(doc: Document, pageUrl: string, minWidth = 500): ImageCandidate[] {
  const seen = new Set<string>();
  const candidates: ImageCandidate[] = [];

  const add = (raw: string | null | undefined, source: ImageCandidate['source'], width?: number) => {
    if (!raw) return;
    let url: URL;
    try {
      url = new URL(raw, pageUrl);
    } catch {
      return;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    if (/\.svg$/i.test(url.pathname) || seen.has(url.href)) return;
    const fromStructuredData = source === 'jsonld' || source === 'og';
    if (!fromStructuredData && (width === undefined || width < minWidth)) return;
    seen.add(url.href);
    candidates.push({ url: url.href, host: url.hostname, width, source });
  };

  for (const product of findJsonLdProducts(doc)) {
    for (const image of product.images) add(image, 'jsonld');
  }
  add(readOpenGraph(doc)['og:image'], 'og');

  for (const source of doc.querySelectorAll('picture source[srcset]')) {
    const best = largestSrcsetEntry(source.getAttribute('srcset') ?? '');
    add(best?.url, 'picture', best?.width);
  }
  for (const img of doc.querySelectorAll('img')) {
    const best = largestSrcsetEntry(img.getAttribute('srcset') || img.getAttribute('data-srcset') || '');
    const width =
      Math.max(best?.width ?? 0, img.naturalWidth || 0, Number(img.getAttribute('width')) || 0) || undefined;
    const raw = [best?.url, img.getAttribute('data-src'), img.currentSrc, img.getAttribute('src')].find(
      (url) => !!url && !url.startsWith('data:'),
    );
    add(raw, 'img', width);
  }

  const order: Record<ImageCandidate['source'], number> = { jsonld: 0, og: 1, picture: 2, img: 2 };
  return candidates.sort((a, b) => order[a.source] - order[b.source] || (b.width ?? 0) - (a.width ?? 0));
}

const SIZE_PARAMS = ['imwidth', 'w', 'width', 'h', 'height', 'ts', 'q', 'quality', 'fmt', 'format'];
const TRANSFORM_SEGMENT = /^[a-z]{1,2}_[^/,]+(,[a-z]{1,2}_[^/,]+)*$/;

/**
 * What a picture is, ignoring how it was sized: drops size/cache query params (H&M `imwidth`,
 * Zara `w` and `ts`) and CDN transform path segments (Myntra `h_1440,q_100,w_1080`).
 */
export function imageIdentity(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  for (const param of SIZE_PARAMS) url.searchParams.delete(param);
  const path = url.pathname
    .split('/')
    .filter((segment) => !TRANSFORM_SEGMENT.test(segment))
    .join('/');
  return `${url.host}${path}${url.search}`;
}

/** Keeps one candidate per picture, at the first one's position but with the widest known variant's URL. */
export function dedupeCandidates(candidates: ImageCandidate[]): ImageCandidate[] {
  const byIdentity = new Map<string, ImageCandidate>();
  for (const candidate of candidates) {
    const identity = imageIdentity(candidate.url);
    const kept = byIdentity.get(identity);
    if (!kept) byIdentity.set(identity, { ...candidate });
    else if ((candidate.width ?? 0) > (kept.width ?? 0)) Object.assign(kept, { url: candidate.url, width: candidate.width });
  }
  return [...byIdentity.values()];
}

function flattenJsonLd(data: unknown): JsonObject[] {
  if (Array.isArray(data)) return data.flatMap(flattenJsonLd);
  if (!isObject(data)) return [];
  const graph = data['@graph'];
  return Array.isArray(graph) ? [data, ...graph.flatMap(flattenJsonLd)] : [data];
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductType(type: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => t === 'Product' || t === 'ProductGroup');
}

function toProduct(node: JsonObject): JsonLdProduct {
  const offer = Array.isArray(node.offers) ? node.offers.find(isObject) : isObject(node.offers) ? node.offers : undefined;
  return {
    name: text(node.name),
    description: text(node.description),
    sku: text(node.sku) ?? text(node.productID) ?? text(node.productGroupID) ?? text(node.mpn),
    color: text(node.color),
    brand: isObject(node.brand) ? text(node.brand.name) : text(node.brand),
    price: offer ? (text(offer.price) ?? text(offer.lowPrice)) : undefined,
    currency: offer ? text(offer.priceCurrency) : undefined,
    images: imageUrls(node.image),
  };
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'number') return String(value);
  return undefined;
}

function imageUrls(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item) => {
    if (typeof item === 'string') return [item];
    const url = isObject(item) ? (text(item.url) ?? text(item.contentUrl)) : undefined;
    return url ? [url] : [];
  });
}
