import { randomUUID } from 'node:crypto';
import { type ClothsyClient, ClothsyFailure, type RemoteTryOn } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

interface MockImage {
  bytes: Uint8Array;
  contentType: string;
  expiresAt: number;
}

interface MockJob {
  id: string;
  createdAt: number;
  durationMs: number;
  outcome: 'success' | 'failed';
  garmentImageId: string;
}

export interface MockState {
  images: Map<string, MockImage>;
  jobs: Map<string, MockJob>;
  jobByIdempotencyKey: Map<string, string>;
}

export const newMockState = (): MockState => ({ images: new Map(), jobs: new Map(), jobByIdempotencyKey: new Map() });

export interface MockOptions {
  /** Fixed time to finish a try-on. Default: random 8–25 s, like Clothsy. */
  latencyMs?: number;
  now?: () => number;
  state?: MockState;
}

/**
 * Mock Clothsy: the same shapes, statuses and error codes as the real API, no credits spent.
 * Put a fixture in the garment title to force an outcome:
 * `[mock:person-rejected]`, `[mock:garment-rejected]`, `[mock:no-credits]`, `[mock:fail]`.
 */
export function createMockClothsy({ latencyMs, now = Date.now, state = newMockState() }: MockOptions = {}): ClothsyClient {
  const liveImage = (id: string) => {
    const image = state.images.get(id);
    return image && image.expiresAt > now() ? image : undefined;
  };

  return {
    mode: 'mock',

    async uploadImage(bytes, contentType) {
      if (bytes.byteLength > MAX_IMAGE_BYTES) throw new ClothsyFailure(413, 'IMAGE_TOO_LARGE', 'Image is over 4 MB.');
      const id = `img_mock_${randomUUID()}`;
      const expiresAt = now() + DAY_MS;
      state.images.set(id, { bytes, contentType, expiresAt });
      return { id, expiresAt: new Date(expiresAt).toISOString() };
    },

    async createTryOn({ personImageId, garmentImageId, title = '', idempotencyKey }) {
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
        throw new ClothsyFailure(400, 'MISSING_IDEMPOTENCY_KEY', 'Idempotency-Key is missing or invalid.');
      }
      const existing = state.jobByIdempotencyKey.get(idempotencyKey);
      if (existing) return { id: existing };
      if (!liveImage(personImageId) || !liveImage(garmentImageId)) {
        throw new ClothsyFailure(400, 'INVALID_IMAGE_ID', 'Unknown or expired image id.');
      }
      if (title.includes('[mock:person-rejected]')) {
        throw new ClothsyFailure(422, 'PERSON_PHOTO_REJECTED', "The photo doesn't clearly show exactly one adult.");
      }
      if (title.includes('[mock:garment-rejected]')) {
        throw new ClothsyFailure(422, 'GARMENT_REJECTED', "This garment isn't available for virtual try-on.");
      }
      if (title.includes('[mock:no-credits]')) {
        throw new ClothsyFailure(402, 'INSUFFICIENT_CREDITS', 'The account has no credits left.');
      }
      const job: MockJob = {
        id: randomUUID(),
        createdAt: now(),
        durationMs: latencyMs ?? 8_000 + Math.floor(Math.random() * 17_000),
        outcome: title.includes('[mock:fail]') ? 'failed' : 'success',
        garmentImageId,
      };
      state.jobs.set(job.id, job);
      state.jobByIdempotencyKey.set(idempotencyKey, job.id);
      return { id: job.id };
    },

    async getTryOn(id): Promise<RemoteTryOn> {
      const job = state.jobs.get(id);
      if (!job) throw new ClothsyFailure(404, 'NOT_FOUND', 'Unknown try-on.');
      if (now() < job.createdAt + job.durationMs) return { id, status: 'pending', resultUrl: null };
      return job.outcome === 'success'
        ? { id, status: 'success', resultUrl: `mock-result:${id}` }
        : { id, status: 'failed', resultUrl: null, message: 'Mock failure requested by the [mock:fail] fixture.' };
    },

    async credits() {
      return 999;
    },

    async downloadResult(resultUrl) {
      const job = state.jobs.get(resultUrl.replace(/^mock-result:/, ''));
      const garment = job ? state.images.get(job.garmentImageId) : undefined;
      return { bytes: new TextEncoder().encode(mockResultSvg(garment)), contentType: 'image/svg+xml' };
    },
  };
}

/** A watermarked placeholder: the garment photo under a "MOCK PREVIEW" stamp. Never a real try-on. */
function mockResultSvg(garment?: MockImage): string {
  const photo = garment
    ? `<image href="data:${garment.contentType};base64,${Buffer.from(garment.bytes).toString('base64')}" width="600" height="800" preserveAspectRatio="xMidYMid meet" opacity="0.8"/>`
    : '';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">' +
    `<rect width="600" height="800" fill="#f3f4f6"/>${photo}` +
    '<g transform="rotate(-30 300 400)" font-family="system-ui, sans-serif" text-anchor="middle" fill="#b91c1c">' +
    '<text x="300" y="400" font-size="64" font-weight="700">MOCK PREVIEW</text>' +
    '<text x="300" y="450" font-size="26">not a real try-on</text></g></svg>'
  );
}
