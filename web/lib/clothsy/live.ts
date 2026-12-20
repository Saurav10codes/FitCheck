import { Clothsy, ClothsyError, RateLimitError } from 'clothsy-ai';
import { type ClothsyClient, ClothsyFailure } from './types';

/**
 * Live client on the official SDK. The SDK already retries 429/5xx and network errors with the
 * same Idempotency-Key, so a retried create never charges twice.
 */
export function createLiveClothsy(apiKey: string): ClothsyClient {
  const sdk = new Clothsy({ apiKey, timeoutMs: 20_000, maxRetries: 2 });

  return {
    mode: 'live',
    uploadImage: (bytes, contentType) => call(() => sdk.images.upload(bytes, { contentType })),
    createTryOn: (input) =>
      call(() =>
        sdk.tryons.create({
          person: { imageId: input.personImageId },
          garment: { imageId: input.garmentImageId },
          title: input.title,
          consent: true,
          idempotencyKey: input.idempotencyKey,
        }),
      ),
    getTryOn: (id) => call(() => sdk.tryons.retrieve(id)),
    credits: () => call(() => sdk.account.credits()),
    async downloadResult(resultUrl) {
      const res = await fetch(resultUrl, { signal: AbortSignal.timeout(20_000) }).catch((error: unknown) => {
        throw new ClothsyFailure(undefined, 'RESULT_DOWNLOAD_FAILED', String(error));
      });
      if (!res.ok) throw new ClothsyFailure(res.status, 'RESULT_DOWNLOAD_FAILED', `HTTP ${res.status}`);
      return {
        bytes: new Uint8Array(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') ?? 'image/jpeg',
      };
    },
  };
}

async function call<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof ClothsyError) {
      const retryAfter = error instanceof RateLimitError ? error.retryAfter : undefined;
      throw new ClothsyFailure(error.status, error.code, error.message, retryAfter);
    }
    throw new ClothsyFailure(undefined, 'NETWORK_ERROR', error instanceof Error ? error.message : String(error));
  }
}
