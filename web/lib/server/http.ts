import { MAX_UPLOAD_BYTES } from '@fitcheck/shared/contract';
import type { z } from 'zod';
import { ApiError } from './errors';

export async function parseJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => {
    throw new ApiError(400, 'INVALID_REQUEST', 'Expected a JSON body.');
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(400, 'INVALID_REQUEST', result.error.issues[0]?.message ?? 'Invalid request body.');
  }
  return result.data;
}

/** Reads a multipart body with the image in its `file` field. */
export async function readImageForm(request: Request): Promise<{ bytes: Uint8Array; form: FormData }> {
  const form = await request.formData().catch(() => {
    throw new ApiError(400, 'INVALID_REQUEST', 'Expected multipart form data with a file field.');
  });
  const file = form.get('file');
  if (!(file instanceof File)) throw new ApiError(400, 'INVALID_REQUEST', 'Missing the file field.');
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, 'IMAGE_TOO_LARGE', 'Images must be 4 MB or smaller.');
  return { bytes: new Uint8Array(await file.arrayBuffer()), form };
}
