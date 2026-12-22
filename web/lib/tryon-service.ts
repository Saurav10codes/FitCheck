import { randomBytes } from 'node:crypto';
import {
  CONSENT_VERSION,
  type GarmentUploadResponse,
  type InstallResponse,
  type MeResponse,
  type PersonUploadResponse,
  type RedeemResponse,
  type TryOnRequest,
  type TryOnResponse,
} from '@fitcheck/shared/contract';
import { type ClothsyClient, ClothsyFailure } from './clothsy/types';
import { ApiError } from './server/errors';
import { extensionFor, sha256Hex, sniffImageType, type ImageType } from './server/images';
import type { Install, Job, TryOnStore } from './store/types';

const SIGNED_URL_TTL_SECONDS = 60 * 60;
/** Re-upload a little before Clothsy's 24 h image expiry, never during a try-on. */
const EXPIRY_MARGIN_MS = 5 * 60_000;
/** Clothsy allows ~60 status polls a minute per account: space polls by the number of jobs in flight. */
const MIN_POLL_INTERVAL_MS = 3_000;
const POLL_MS_PER_PENDING_JOB = 1_000;
const CREDITS_TTL_MS = 60_000;

export interface TryOnServiceDeps {
  store: TryOnStore;
  clothsy: ClothsyClient;
  creditFloor: number;
  defaultLiveQuota: number;
  /** Access code (upper case) → live try-ons it unlocks. */
  judgeCodes?: Map<string, number>;
  judgeCodeMaxInstalls?: number;
  now?: () => number;
}

/** Same person upload + same garment upload → same key, so a retried create never charges twice. */
export function idempotencyKey(personImageId: string, garmentImageId: string): string {
  return sha256Hex(`${personImageId}|${garmentImageId}`);
}

/**
 * The only code that starts Clothsy try-ons: cache → ownership and expiry → in-flight dedupe →
 * credit floor and quota → create with an idempotency key (CLAUDE.md §7).
 */
export class TryOnService {
  private readonly store: TryOnStore;
  private readonly clothsy: ClothsyClient;
  private readonly now: () => number;
  private credits: { value: number; at: number } | null = null;

  constructor(private readonly deps: TryOnServiceDeps) {
    this.store = deps.store;
    this.clothsy = deps.clothsy;
    this.now = deps.now ?? Date.now;
  }

  async createInstall(consentVersion: string = CONSENT_VERSION): Promise<InstallResponse> {
    const token = `fc_${randomBytes(32).toString('base64url')}`;
    const install = await this.store.createInstall({
      tokenHash: sha256Hex(token),
      consentVersion,
      liveRemaining: this.deps.defaultLiveQuota,
    });
    return { installId: install.id, token };
  }

  async authenticate(request: Request): Promise<Install> {
    const match = /^Bearer (fc_[A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '');
    const install = match?.[1] ? await this.store.findInstallByTokenHash(sha256Hex(match[1])) : null;
    if (!install) throw new ApiError(401, 'UNAUTHORIZED', 'Missing or unknown install token.');
    return install;
  }

  me(install: Install): MeResponse {
    return { installId: install.id, mode: this.clothsy.mode, liveRemaining: install.liveRemaining };
  }

  /** One cheap database query, so the free Supabase project never counts as inactive (it pauses after a week). */
  async keepAlive(): Promise<number> {
    return this.store.countPendingJobs();
  }

  /** Delete my data. Clothsy's own copies of uploads expire on their side (IDs after 24 h). */
  async deleteInstall(install: Install): Promise<void> {
    await this.store.deleteInstallData(install.id);
  }

  /** Unlocks live try-ons for a judge or the owner, and exempts the install from the credit floor. */
  async redeem(install: Install, code: string): Promise<RedeemResponse> {
    const normalized = code.trim().toUpperCase();
    const bonus = this.deps.judgeCodes?.get(normalized);
    if (!bonus) throw new ApiError(400, 'INVALID_CODE', "That code isn't valid.");
    const liveRemaining = await this.store.redeemJudgeCode(
      install.id,
      sha256Hex(normalized),
      bonus,
      this.deps.judgeCodeMaxInstalls ?? 2,
    );
    if (liveRemaining < 0) throw new ApiError(409, 'INVALID_CODE', 'This code is already in use on other installs.');
    return { liveRemaining };
  }

  /** Uploads the shopper photo to Clothsy. Only its hash and Clothsy id are kept, never the photo. */
  async uploadPerson(install: Install, bytes: Uint8Array): Promise<PersonUploadResponse> {
    const type = imageTypeOf(bytes);
    const personHash = sha256Hex(bytes);
    const existing = await this.store.findPersonImage(install.id, personHash);
    if (existing && this.fresh(existing.expiresAt)) return { personHash, expiresAt: existing.expiresAt };

    const uploaded = await this.callClothsy(() => this.clothsy.uploadImage(bytes, type));
    await this.store.upsertPersonImage({
      installId: install.id,
      personHash,
      clothsyImageId: uploaded.id,
      expiresAt: uploaded.expiresAt,
    });
    return { personHash, expiresAt: uploaded.expiresAt };
  }

  async uploadGarment(
    install: Install,
    bytes: Uint8Array,
    { garmentKey, title }: { garmentKey: string; title: string },
  ): Promise<GarmentUploadResponse> {
    const type = imageTypeOf(bytes);
    const existing = await this.store.findGarmentImage(install.id, garmentKey);
    if (existing && this.fresh(existing.expiresAt)) return { garmentKey, expiresAt: existing.expiresAt };

    const storagePath = `garments/${install.id}/${sha256Hex(garmentKey)}.${extensionFor(type)}`;
    await this.store.putObject(storagePath, bytes, type);
    const uploaded = await this.callClothsy(() => this.clothsy.uploadImage(bytes, type));
    await this.store.upsertGarmentImage({
      installId: install.id,
      garmentKey,
      title,
      storagePath,
      clothsyImageId: uploaded.id,
      expiresAt: uploaded.expiresAt,
    });
    return { garmentKey, expiresAt: uploaded.expiresAt };
  }

  async startTryOn(install: Install, { personHash, garmentKey }: TryOnRequest): Promise<TryOnResponse> {
    const person = await this.store.findPersonImage(install.id, personHash);
    if (!person) throw new ApiError(409, 'PERSON_EXPIRED', 'Upload your photo again.');

    const cachedPath = await this.store.findCachedResult(personHash, garmentKey);
    if (cachedPath) {
      const job = await this.store.createJob({
        installId: install.id,
        personHash,
        garmentKey,
        mode: 'live',
        cached: true,
        clothsyId: null,
        status: 'success',
        storagePath: cachedPath,
      });
      return this.toResponse(job);
    }

    if (!this.fresh(person.expiresAt)) throw new ApiError(409, 'PERSON_EXPIRED', 'Upload your photo again.');
    const garment = await this.store.findGarmentImage(install.id, garmentKey);
    if (!garment || !this.fresh(garment.expiresAt)) {
      throw new ApiError(409, 'GARMENT_EXPIRED', 'Upload the garment image again.');
    }

    const inFlight = await this.store.findPendingJob(install.id, personHash, garmentKey);
    if (inFlight) return this.toResponse(inFlight);

    const live = this.clothsy.mode === 'live';
    if (live) {
      await this.ensureAboveCreditFloor(install);
      if (!(await this.store.consumeLiveTryOn(install.id))) {
        throw new ApiError(403, 'QUOTA_EXCEEDED', 'No live try-ons left for this install.');
      }
    }

    try {
      const created = await this.callClothsy(
        () =>
          this.clothsy.createTryOn({
            personImageId: person.clothsyImageId,
            garmentImageId: garment.clothsyImageId,
            title: garment.title,
            idempotencyKey: idempotencyKey(person.clothsyImageId, garment.clothsyImageId),
          }),
        { install, personHash, garmentKey },
      );
      if (live && this.credits) this.credits.value--;
      const job = await this.store.createJob({
        installId: install.id,
        personHash,
        garmentKey,
        mode: this.clothsy.mode,
        cached: false,
        clothsyId: created.id,
        status: 'pending',
      });
      return this.toResponse(job);
    } catch (error) {
      if (live) await this.store.refundLiveTryOn(install.id);
      throw error;
    }
  }

  async getTryOn(install: Install, jobId: string): Promise<TryOnResponse> {
    const job = await this.store.findJob(install.id, jobId);
    if (!job) throw new ApiError(404, 'NOT_FOUND', 'Unknown try-on.');
    if (job.status !== 'pending' || !job.clothsyId) return this.toResponse(job);

    const spacing = Math.max(MIN_POLL_INTERVAL_MS, (await this.store.countPendingJobs()) * POLL_MS_PER_PENDING_JOB);
    if (!(await this.store.claimPoll(job.id, spacing))) return this.toResponse(job);

    try {
      const remote = await this.clothsy.getTryOn(job.clothsyId);
      if (remote.status === 'pending') return this.toResponse(job);

      const latencyMs = this.now() - Date.parse(job.createdAt);
      if (remote.status === 'failed' || !remote.resultUrl) {
        const failed = await this.store.finishJob(job.id, {
          status: 'failed',
          message: remote.message ?? 'The try-on failed. No credit was used.',
          latencyMs,
        });
        if (job.mode === 'live') await this.store.refundLiveTryOn(install.id);
        return this.toResponse(failed);
      }

      // Clothsy result URLs expire after 24 h: keep our own copy of the bytes.
      const result = await this.clothsy.downloadResult(remote.resultUrl);
      const name = job.mode === 'live' ? sha256Hex(job.garmentKey) : `mock-${job.id}`;
      const storagePath = `results/${job.personHash}/${name}.${extensionFor(result.contentType)}`;
      await this.store.putObject(storagePath, result.bytes, result.contentType);
      if (job.mode === 'live') await this.store.saveCachedResult(job.personHash, job.garmentKey, storagePath);
      return this.toResponse(await this.store.finishJob(job.id, { status: 'success', storagePath, latencyMs }));
    } catch (error) {
      // A rate limit or network blip: report pending and let the next poll try again.
      if (error instanceof ClothsyFailure && error.retryable) return this.toResponse(job);
      throw error instanceof ClothsyFailure ? toApiError(error) : error;
    }
  }

  private async toResponse(job: Job): Promise<TryOnResponse> {
    const response: TryOnResponse = { jobId: job.id, status: job.status, mode: job.mode, cached: job.cached };
    if (job.status === 'success' && job.storagePath) {
      response.resultUrl = await this.store.signedUrl(job.storagePath, SIGNED_URL_TTL_SECONDS);
    }
    if (job.message) response.message = job.message;
    if (job.latencyMs !== null) response.latencyMs = job.latencyMs;
    return response;
  }

  private fresh(expiresAt: string): boolean {
    return Date.parse(expiresAt) - this.now() > EXPIRY_MARGIN_MS;
  }

  private async ensureAboveCreditFloor(install: Install): Promise<void> {
    if (install.isJudge) return;
    if (!this.credits || this.now() - this.credits.at > CREDITS_TTL_MS) {
      const value = await this.callClothsy(() => this.clothsy.credits());
      this.credits = { value, at: this.now() };
    }
    if (this.credits.value <= this.deps.creditFloor) {
      throw new ApiError(503, 'DEMO_MODE', 'Live try-ons are paused to save credits for judging.');
    }
  }

  private async callClothsy<T>(
    request: () => Promise<T>,
    images?: { install: Install; personHash: string; garmentKey: string },
  ): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ClothsyFailure)) throw error;
      if (error.code === 'INVALID_IMAGE_ID' && images) {
        await this.store.expireImages(images.install.id, images.personHash, images.garmentKey);
        throw new ApiError(409, 'PERSON_EXPIRED', 'Your uploads expired. Upload your photo again.');
      }
      throw toApiError(error);
    }
  }
}

function imageTypeOf(bytes: Uint8Array): ImageType {
  const type = sniffImageType(bytes);
  if (!type) throw new ApiError(400, 'UNSUPPORTED_IMAGE', 'Send a JPEG or PNG image.');
  return type;
}

function toApiError(error: ClothsyFailure): ApiError {
  switch (error.code) {
    case 'PERSON_PHOTO_REJECTED':
      return new ApiError(422, 'PERSON_PHOTO_REJECTED', 'Use a clear, full-length photo of just you.');
    case 'GARMENT_REJECTED':
      return new ApiError(422, 'GARMENT_REJECTED', "This item can't be tried on. Try another photo of it.");
    case 'IMAGE_REJECTED':
      return new ApiError(422, 'IMAGE_REJECTED', "This photo of the item couldn't be used. Try another photo of it.");
    case 'UNSUPPORTED_IMAGE':
      return new ApiError(400, 'UNSUPPORTED_IMAGE', 'Send a JPEG or PNG image.');
    case 'IMAGE_TOO_LARGE':
      return new ApiError(413, 'IMAGE_TOO_LARGE', 'Images must be 4 MB or smaller.');
    case 'INSUFFICIENT_CREDITS':
      return new ApiError(503, 'DEMO_MODE', 'Live try-ons are paused: no credits left.');
    case 'RATE_LIMITED':
      return new ApiError(429, 'RATE_LIMITED', 'Too many try-ons at once. Try again shortly.', error.retryAfterSeconds);
    default:
      console.error(`Clothsy error ${error.status ?? 'network'} ${error.code}: ${error.message}`);
      return new ApiError(502, 'UPSTREAM_ERROR', 'The try-on service is unavailable. Try again shortly.');
  }
}
