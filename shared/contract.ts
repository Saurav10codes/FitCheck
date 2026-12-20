/**
 * The FitCheck API contract, shared by the extension and the web API (docs/PLAN.md §4).
 * Request bodies are zod schemas because the server validates them; responses are types.
 */
import { z } from 'zod';

export const API_PREFIX = '/api/v1';

/** Largest image the API accepts. The extension sends JPEGs of at most 1.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Bump when the consent wording in the onboarding screen changes. */
export const CONSENT_VERSION = '2026-12-20';

export const ERROR_CODES = [
  'UNAUTHORIZED',
  'INVALID_REQUEST',
  'NOT_FOUND',
  'UNSUPPORTED_IMAGE',
  'IMAGE_TOO_LARGE',
  /** The shopper photo is unknown or its Clothsy upload expired: upload it again. */
  'PERSON_EXPIRED',
  /** The garment image is unknown or its Clothsy upload expired: upload it again. */
  'GARMENT_EXPIRED',
  'PERSON_PHOTO_REJECTED',
  'GARMENT_REJECTED',
  'IMAGE_REJECTED',
  /** This install has no live try-ons left. */
  'QUOTA_EXCEEDED',
  /** Live try-ons are paused (credit floor reached or no credits). */
  'DEMO_MODE',
  'RATE_LIMITED',
  /** The access code is unknown or already used on its maximum number of installs. */
  'INVALID_CODE',
  'UPSTREAM_ERROR',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: string;
  code: ErrorCode;
}

/** POST /install: the onboarding consent, every box ticked. */
export const installRequest = z.object({
  consentVersion: z.literal(CONSENT_VERSION),
  adult: z.literal(true),
  ownPhoto: z.literal(true),
  aiPreviewUnderstood: z.literal(true),
});
export type InstallRequest = z.infer<typeof installRequest>;

export interface InstallResponse {
  installId: string;
  /** Send as `Authorization: Bearer <token>`. Shown once; the server keeps only its hash. */
  token: string;
}

/** `store:productId` or `store:productId:colour` from a store adapter, or `sha256:<hex>` as a fallback. */
export const garmentKey = z
  .string()
  .regex(/^[a-z0-9]+:[A-Za-z0-9._-]{1,100}(:[A-Za-z0-9._-]{1,60})?$/, 'Invalid garment key');

export const personHash = z.string().regex(/^[a-f0-9]{64}$/, 'Invalid person hash');

/** POST /garment form fields (the image itself is the `file` field). */
export const garmentFields = z.object({
  garmentKey,
  title: z.string().trim().min(1).max(120),
});

export interface PersonUploadResponse {
  personHash: string;
  expiresAt: string;
}

export interface GarmentUploadResponse {
  garmentKey: string;
  expiresAt: string;
}

/** POST /tryons */
export const tryOnRequest = z.object({ personHash, garmentKey });
export type TryOnRequest = z.infer<typeof tryOnRequest>;

export type TryOnStatus = 'pending' | 'success' | 'failed';

/** POST /tryons and GET /tryons/:id */
export interface TryOnResponse {
  jobId: string;
  status: TryOnStatus;
  /** `mock` results are watermarked placeholders, never real try-ons. */
  mode: 'mock' | 'live';
  /** Served from the cache: no credit was spent. */
  cached: boolean;
  /** Signed URL, valid for 1 hour, once `status` is `success`. */
  resultUrl?: string;
  message?: string;
  latencyMs?: number;
}

/** POST /redeem: a judge or owner access code that unlocks live try-ons. */
export const redeemRequest = z.object({ code: z.string().trim().min(8).max(64) });

export interface RedeemResponse {
  liveRemaining: number;
}

/** A numbered piece of product-page text. Decision cards may only state what snippets say, citing their ids. */
export const snippet = z.object({
  id: z.string().regex(/^S\d{1,2}$/),
  text: z.string().trim().min(1).max(400),
});
export type Snippet = z.infer<typeof snippet>;

/** Source id for facts read from the garment photo (colour, style) rather than from page text. */
export const IMAGE_SOURCE = 'IMG';

export const CARD_TOPICS = ['fabric', 'fit', 'care', 'returns', 'price', 'style', 'other'] as const;
export const CARD_TONES = ['plus', 'neutral', 'watch'] as const;

const cardSignal = z.object({
  topic: z.enum(CARD_TOPICS),
  text: z.string().min(1).max(200),
  tone: z.enum(CARD_TONES),
  /** Snippet ids (S1…) or IMG. */
  sources: z.array(z.string().max(8)).min(1).max(6),
});

export const decisionCard = z.object({
  summary: z.string().min(1).max(300),
  signals: z.array(cardSignal).max(8),
  /** Facts a buyer would want that the page doesn't state. */
  unknowns: z.array(z.string().max(200)).max(6),
  /** Which model wrote it; `mock` for placeholder cards. */
  model: z.string().max(80),
});
export type DecisionCard = z.infer<typeof decisionCard>;
export type CardSignal = z.infer<typeof cardSignal>;

/** POST /cards */
export const cardRequest = z.object({
  garmentKey,
  title: z.string().trim().min(1).max(200),
  store: z.string().max(40),
  price: z.string().max(20).optional(),
  currency: z.string().max(8).optional(),
  snippets: z.array(snippet).max(40),
});
export type CardRequest = z.infer<typeof cardRequest>;

/** POST /verdict: two or three pinned items, labelled A, B, C in order. */
export const verdictRequest = z.object({
  items: z
    .array(
      z.object({
        garmentKey,
        title: z.string().trim().min(1).max(200),
        store: z.string().max(40),
        price: z.string().max(20).optional(),
        currency: z.string().max(8).optional(),
        card: decisionCard,
      }),
    )
    .min(2)
    .max(3),
});
export type VerdictRequest = z.infer<typeof verdictRequest>;

export interface Verdict {
  /** garmentKey of the recommended item, or null when the evidence doesn't favour one. */
  pick: string | null;
  headline: string;
  /** Each reason cites card sources as `<letter>:<source>`, e.g. `B:S2`. */
  reasons: Array<{ text: string; sources: string[] }>;
  tradeoffs: string[];
  model: string;
}

/** GET /me */
export interface MeResponse {
  installId: string;
  mode: 'mock' | 'live';
  liveRemaining: number;
}
