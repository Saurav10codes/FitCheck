import type { TryOnResponse } from '@fitcheck/shared/contract';
import { garmentKeyFor, type Product } from './adapters';
import { type Api, ApiError, isUnknownInstall } from './api';
import type { Person, RailItem, Session } from './storage';

/** Stop auto-polling after this long; the item offers "Check again". */
export const POLL_TIMEOUT_MS = 3 * 60_000;
/** Signed result URLs live 1 hour; refresh a bit before. */
export const RESULT_URL_MAX_AGE_MS = 50 * 60_000;

export interface FlowDeps {
  api: Pick<Api, 'uploadPerson' | 'uploadGarment' | 'startTryOn' | 'getTryOn'>;
  getSession(): Promise<Session | undefined>;
  getPerson(): Promise<Person | undefined>;
  setPerson(person: Person): Promise<void>;
  photoBlob(person: Person): Promise<Blob>;
  /** Fetches the garment image from the shopper's browser and converts it to an upload-ready JPEG. */
  fetchGarment(imageUrl: string): Promise<Blob>;
  saveItem(item: RailItem): Promise<void>;
  now(): number;
}

/**
 * Starts (or restarts) the try-on for one product and records every step on its rail item.
 * The garment is uploaded only when the API asks for it, so cache hits never fetch it.
 */
export async function runTryOn(deps: FlowDeps, product: Product, imageUrl = product.images[0] ?? ''): Promise<RailItem> {
  const garmentKey = garmentKeyFor(product, imageUrl);
  let item: RailItem = { garmentKey, product, imageUrl, status: 'preparing', addedAt: deps.now() };
  const save = async (patch: Partial<RailItem>) => {
    item = { ...item, ...patch };
    await deps.saveItem(item);
    return item;
  };
  await save({});

  const session = await deps.getSession();
  let person = await deps.getPerson();
  if (!session || !person) return save({ status: 'needs-photo', message: 'Add your photo to see this on you.' });

  try {
    let response: TryOnResponse | undefined;
    // Each expiry is fixed at most once: a fresh photo upload, then a fresh garment upload.
    for (let attempt = 0; attempt < 3 && !response; attempt++) {
      try {
        response = await deps.api.startTryOn(session.token, { personHash: person.personHash, garmentKey });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.code === 'PERSON_EXPIRED') {
          const uploaded = await deps.api.uploadPerson(session.token, await deps.photoBlob(person));
          person = { ...person, personHash: uploaded.personHash };
          await deps.setPerson(person);
        } else if (error.code === 'GARMENT_EXPIRED') {
          const garment = await deps.fetchGarment(imageUrl).catch(() => {
            throw new ApiError(0, 'UNSUPPORTED_IMAGE', "Couldn't load the product photo from the store.");
          });
          await deps.api.uploadGarment(session.token, garment, garmentKey, product.title);
        } else {
          throw error;
        }
      }
    }
    if (!response) throw new ApiError(0, 'INTERNAL_ERROR', 'Could not start the try-on. Try again.');
    return save({ ...fromResponse(response, deps.now()), personHash: person.personHash });
  } catch (error) {
    if (isUnknownInstall(error)) return item;
    return save(errorPatch(error));
  }
}

/** One status check for a pending item (the API coalesces checks, so calling often is cheap). */
export async function pollItem(deps: Pick<FlowDeps, 'api' | 'getSession' | 'saveItem' | 'now'>, item: RailItem): Promise<RailItem> {
  const session = await deps.getSession();
  if (!session || !item.jobId) return item;
  if (item.status === 'pending' && deps.now() - item.addedAt > POLL_TIMEOUT_MS) {
    const timedOut: RailItem = { ...item, status: 'error', errorCode: 'TIMEOUT', message: 'Still rendering. Check again in a moment.' };
    await deps.saveItem(timedOut);
    return timedOut;
  }
  try {
    const updated: RailItem = { ...item, ...fromResponse(await deps.api.getTryOn(session.token, item.jobId), deps.now()) };
    await deps.saveItem(updated);
    return updated;
  } catch (error) {
    // A network blip while polling: keep the item pending and try on the next tick.
    if (error instanceof ApiError && error.code === 'NETWORK') return item;
    if (isUnknownInstall(error)) return item;
    const failed: RailItem = { ...item, ...errorPatch(error) };
    await deps.saveItem(failed);
    return failed;
  }
}

/** A finished item whose signed result URL is about to expire needs a fresh one. */
export function needsFreshResultUrl(item: RailItem, now: number): boolean {
  return (
    item.status === 'success' &&
    !!item.jobId &&
    (item.resultUrlAt === undefined || now - item.resultUrlAt > RESULT_URL_MAX_AGE_MS)
  );
}

function fromResponse(response: TryOnResponse, now: number): Partial<RailItem> {
  return {
    status: response.status,
    jobId: response.jobId,
    mode: response.mode,
    cached: response.cached,
    resultUrl: response.resultUrl,
    resultUrlAt: response.resultUrl ? now : undefined,
    latencyMs: response.latencyMs,
    message: response.message,
    errorCode: undefined,
  };
}

function errorPatch(error: unknown): Partial<RailItem> {
  if (error instanceof ApiError) return { status: 'error', errorCode: error.code, message: error.message };
  return { status: 'error', errorCode: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : String(error) };
}
