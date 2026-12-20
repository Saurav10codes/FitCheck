import type { ImageType } from '../server/images';

export interface UploadedImage {
  id: string;
  expiresAt: string;
}

export interface CreateTryOnInput {
  personImageId: string;
  garmentImageId: string;
  title?: string;
  idempotencyKey: string;
}

export interface RemoteTryOn {
  id: string;
  status: 'pending' | 'success' | 'failed';
  resultUrl: string | null;
  message?: string;
}

export interface ResultImage {
  bytes: Uint8Array;
  contentType: string;
}

/** The Clothsy calls FitCheck makes, implemented by the official SDK (live) and by a mock. */
export interface ClothsyClient {
  readonly mode: 'mock' | 'live';
  uploadImage(bytes: Uint8Array, contentType: ImageType): Promise<UploadedImage>;
  createTryOn(input: CreateTryOnInput): Promise<{ id: string }>;
  getTryOn(id: string): Promise<RemoteTryOn>;
  credits(): Promise<number>;
  downloadResult(resultUrl: string): Promise<ResultImage>;
}

/** A failed Clothsy call. `code` is Clothsy's stable error code; `status` is absent for network errors. */
export class ClothsyFailure extends Error {
  constructor(
    readonly status: number | undefined,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }

  get retryable(): boolean {
    return this.status === undefined || this.status === 429 || this.status >= 500;
  }
}
