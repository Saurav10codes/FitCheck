import type { ApiErrorBody, ErrorCode } from '@fitcheck/shared/contract';
import { unstable_rethrow } from 'next/navigation';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown): Response {
  // Next signals control flow (such as "this route can't be prerendered") by throwing; let it through.
  unstable_rethrow(error);
  if (error instanceof ApiError) {
    const headers = error.retryAfterSeconds ? { 'Retry-After': String(error.retryAfterSeconds) } : undefined;
    return Response.json({ error: error.message, code: error.code } satisfies ApiErrorBody, {
      status: error.status,
      headers,
    });
  }
  console.error('Unhandled API error:', error instanceof Error ? error.message : error);
  return Response.json({ error: 'Something went wrong.', code: 'INTERNAL_ERROR' } satisfies ApiErrorBody, {
    status: 500,
  });
}
