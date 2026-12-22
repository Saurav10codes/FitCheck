import {
  API_PREFIX,
  CONSENT_VERSION,
  type ApiErrorBody,
  type CardRequest,
  type DecisionCard,
  type ErrorCode,
  type GarmentUploadResponse,
  type InstallResponse,
  type MeResponse,
  type PersonUploadResponse,
  type RedeemResponse,
  type TryOnRequest,
  type TryOnResponse,
  type Verdict,
  type VerdictRequest,
} from '@fitcheck/shared/contract';
import { API_BASE_URL } from './config';
import { resetUnknownInstall } from './reset';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    /** From Retry-After on 429 responses. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

/** The server doesn't know this install any more; local data has been reset, so don't save anything for it. */
export const isUnknownInstall = (error: unknown) => error instanceof ApiError && error.code === 'UNAUTHORIZED';

const NETWORK_ATTEMPTS = 3;
const RETRY_DELAY_MS = 700;

interface RequestOptions {
  token?: string;
  json?: unknown;
  form?: FormData;
  method?: 'DELETE';
}

async function request<T>(path: string, { token, json, form, method }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (json !== undefined) headers['content-type'] = 'application/json';
  const body = json !== undefined ? JSON.stringify(json) : form;

  // The first request after the extension (re)starts can fail to connect once. Every API call is safe to
  // repeat (a repeated start returns the same job; uploads are keyed by hash), so retry network failures.
  let res: Response | undefined;
  for (let attempt = 1; !res; attempt++) {
    try {
      res = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, { method: method ?? (body ? 'POST' : 'GET'), headers, body });
    } catch (error) {
      if (attempt >= NETWORK_ATTEMPTS) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ApiError(0, 'NETWORK', `Can't reach the FitCheck API at ${API_BASE_URL} (${reason}). Is it running?`);
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * RETRY_DELAY_MS));
    }
  }
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  // Every FitCheck API error is JSON with a code. Anything else is another server on that address.
  if (!res.ok && !data?.code) {
    throw new ApiError(res.status, 'NETWORK', `${API_BASE_URL} isn't the FitCheck API (HTTP ${res.status}). Is pnpm dev:web running?`);
  }
  if (!res.ok) {
    if (token && data?.code === 'UNAUTHORIZED') await resetUnknownInstall(token);
    const retryAfter = Number(res.headers.get('retry-after')) || undefined;
    throw new ApiError(res.status, data?.code ?? 'INTERNAL_ERROR', data?.error ?? `Request failed (HTTP ${res.status}).`, retryAfter);
  }
  return data as T;
}

const imageForm = (image: Blob, fields: Record<string, string> = {}) => {
  const form = new FormData();
  form.set('file', image, 'image.jpg');
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
};

export const api = {
  install: () =>
    request<InstallResponse>('/install', {
      json: { consentVersion: CONSENT_VERSION, adult: true, ownPhoto: true, aiPreviewUnderstood: true },
    }),
  uploadPerson: (token: string, photo: Blob) => request<PersonUploadResponse>('/person', { token, form: imageForm(photo) }),
  uploadGarment: (token: string, image: Blob, garmentKey: string, title: string) =>
    request<GarmentUploadResponse>('/garment', { token, form: imageForm(image, { garmentKey, title }) }),
  startTryOn: (token: string, body: TryOnRequest) => request<TryOnResponse>('/tryons', { token, json: body }),
  getTryOn: (token: string, jobId: string) => request<TryOnResponse>(`/tryons/${jobId}`, { token }),
  me: (token: string) => request<MeResponse>('/me', { token }),
  deleteMe: (token: string) => request<null>('/me', { token, method: 'DELETE' }),
  redeem: (token: string, code: string) => request<RedeemResponse>('/redeem', { token, json: { code } }),
  card: (token: string, body: CardRequest) => request<DecisionCard>('/cards', { token, json: body }),
  verdict: (token: string, body: VerdictRequest) => request<Verdict>('/verdict', { token, json: body }),
};

export type Api = typeof api;
