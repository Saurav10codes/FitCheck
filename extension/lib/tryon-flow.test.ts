import type { TryOnResponse } from '@fitcheck/shared/contract';
import { describe, expect, it, vi } from 'vitest';
import type { Product } from './adapters';
import { ApiError } from './api';
import type { RailItem } from './storage';
import { needsFreshResultUrl, pollItem, POLL_TIMEOUT_MS, runTryOn, type FlowDeps } from './tryon-flow';

const product: Product = {
  store: 'zara',
  productId: '03046272',
  color: '800',
  title: 'Biker jacket',
  url: 'https://www.zara.com/in/en/jacket-p03046272.html',
  images: ['https://static.zara.net/jacket-p.jpg'],
  garmentKey: 'zara:03046272:800',
};

const pending: TryOnResponse = { jobId: 'job-1', status: 'pending', mode: 'mock', cached: false };

function setup(startResults: Array<TryOnResponse | ApiError>) {
  let clock = 1_000;
  const saved: RailItem[] = [];
  const start = vi.fn(async () => {
    const next = startResults.shift();
    if (!next) throw new Error('unexpected extra start');
    if (next instanceof ApiError) throw next;
    return next;
  });
  const deps: FlowDeps = {
    api: {
      startTryOn: start,
      uploadPerson: vi.fn(async () => ({ personHash: 'b'.repeat(64), expiresAt: '' })),
      uploadGarment: vi.fn(async () => ({ garmentKey: product.garmentKey, expiresAt: '' })),
      getTryOn: vi.fn(async () => ({ ...pending, status: 'success' as const, resultUrl: 'https://signed/result', latencyMs: 9000 })),
    },
    getSession: async () => ({ installId: 'i', token: 'fc_token' }),
    getPerson: async () => ({ personHash: 'a'.repeat(64), photo: 'data:image/jpeg;base64,AA' }),
    setPerson: vi.fn(async () => {}),
    photoBlob: async () => new Blob(['photo']),
    fetchGarment: vi.fn(async () => new Blob(['garment'])),
    saveItem: async (item) => {
      saved.push(item);
    },
    now: () => clock,
  };
  return { deps, saved, start, advance: (ms: number) => (clock += ms) };
}

describe('runTryOn', () => {
  it('uploads the garment only when the API asks, then records the pending job', async () => {
    const { deps, start } = setup([new ApiError(409, 'GARMENT_EXPIRED', 'upload it'), pending]);
    const item = await runTryOn(deps, product);
    expect(item).toMatchObject({ status: 'pending', jobId: 'job-1', mode: 'mock', imageUrl: product.images[0], personHash: 'a'.repeat(64) });
    expect(deps.fetchGarment).toHaveBeenCalledWith(product.images[0]);
    expect(deps.api.uploadGarment).toHaveBeenCalledWith('fc_token', expect.any(Blob), product.garmentKey, product.title);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('never fetches the garment for a cache hit', async () => {
    const { deps } = setup([{ jobId: 'job-2', status: 'success', mode: 'live', cached: true, resultUrl: 'https://signed/x' }]);
    const item = await runTryOn(deps, product);
    expect(item).toMatchObject({ status: 'success', cached: true, resultUrl: 'https://signed/x' });
    expect(deps.fetchGarment).not.toHaveBeenCalled();
  });

  it('uses a separate garment key when the shopper picks another photo of the item', async () => {
    const { deps, start } = setup([new ApiError(409, 'GARMENT_EXPIRED', 'upload it'), pending]);
    const other = 'https://static.zara.net/jacket-a1.jpg';
    const item = await runTryOn(deps, { ...product, images: [...product.images, other] }, other);
    expect(item.garmentKey).toMatch(/^zara:03046272:800\.[0-9a-f]{8}$/);
    expect(item.imageUrl).toBe(other);
    expect(deps.fetchGarment).toHaveBeenCalledWith(other);
    expect(start).toHaveBeenLastCalledWith('fc_token', expect.objectContaining({ garmentKey: item.garmentKey }));
  });

  it('re-uploads the on-device photo when Clothsy’s copy expired, then the garment', async () => {
    const { deps } = setup([
      new ApiError(409, 'PERSON_EXPIRED', 'again'),
      new ApiError(409, 'GARMENT_EXPIRED', 'again'),
      pending,
    ]);
    const item = await runTryOn(deps, product);
    expect(item.status).toBe('pending');
    // The item records the photo that actually made it: the re-uploaded one.
    expect(item.personHash).toBe('b'.repeat(64));
    expect(deps.api.uploadPerson).toHaveBeenCalledTimes(1);
    expect(deps.setPerson).toHaveBeenCalledWith(expect.objectContaining({ personHash: 'b'.repeat(64) }));
    expect(deps.api.uploadGarment).toHaveBeenCalledTimes(1);
  });

  it('waits for the photo when onboarding is not finished', async () => {
    const { deps, start } = setup([]);
    deps.getPerson = async () => undefined;
    expect((await runTryOn(deps, product)).status).toBe('needs-photo');
    expect(start).not.toHaveBeenCalled();
  });

  it('records API errors on the item', async () => {
    const { deps } = setup([new ApiError(422, 'GARMENT_REJECTED', "This item can't be tried on.")]);
    expect(await runTryOn(deps, product)).toMatchObject({ status: 'error', errorCode: 'GARMENT_REJECTED' });
  });

  it('saves no error when the server no longer knows the install (this device was just reset)', async () => {
    const { deps, saved } = setup([new ApiError(401, 'UNAUTHORIZED', 'Missing or unknown install token.')]);
    await runTryOn(deps, product);
    expect(saved.some((item) => item.status === 'error')).toBe(false);
  });

  it('saves a preparing state before any network call', async () => {
    const { deps, saved } = setup([pending]);
    await runTryOn(deps, product);
    expect(saved[0]?.status).toBe('preparing');
  });
});

describe('pollItem', () => {
  it('stores the finished result', async () => {
    const { deps } = setup([]);
    const item = await pollItem(deps, { garmentKey: product.garmentKey, product, imageUrl: '', status: 'pending', addedAt: 1_000, jobId: 'job-1' });
    expect(item).toMatchObject({ status: 'success', resultUrl: 'https://signed/result', latencyMs: 9000 });
  });

  it('stops after the timeout and keeps network blips pending', async () => {
    const { deps, advance } = setup([]);
    const base: RailItem = { garmentKey: product.garmentKey, product, imageUrl: '', status: 'pending', addedAt: 1_000, jobId: 'job-1' };
    deps.api.getTryOn = vi.fn(async () => {
      throw new ApiError(0, 'NETWORK', 'offline');
    });
    expect((await pollItem(deps, base)).status).toBe('pending');
    advance(POLL_TIMEOUT_MS + 1);
    expect(await pollItem(deps, base)).toMatchObject({ status: 'error', errorCode: 'TIMEOUT' });
  });
});

describe('needsFreshResultUrl', () => {
  it('is true for results whose signed URL is about to expire', () => {
    const item: RailItem = { garmentKey: 'k', product, imageUrl: '', status: 'success', addedAt: 0, jobId: 'j', resultUrlAt: 0 };
    expect(needsFreshResultUrl(item, 10 * 60_000)).toBe(false);
    expect(needsFreshResultUrl(item, 55 * 60_000)).toBe(true);
  });
});
