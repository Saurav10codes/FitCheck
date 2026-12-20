import { garmentFields } from '@fitcheck/shared/contract';
import { tryOnService } from '@/lib/server/context';
import { ApiError, errorResponse } from '@/lib/server/errors';
import { readImageForm } from '@/lib/server/http';

/** Stores the garment image (fetched by the extension from the shopper's browser) and uploads it to Clothsy. */
export async function POST(request: Request) {
  try {
    const service = tryOnService();
    const install = await service.authenticate(request);
    const { bytes, form } = await readImageForm(request);
    const fields = garmentFields.safeParse({ garmentKey: form.get('garmentKey'), title: form.get('title') });
    if (!fields.success) {
      throw new ApiError(400, 'INVALID_REQUEST', fields.error.issues[0]?.message ?? 'Invalid garment fields.');
    }
    return Response.json(await service.uploadGarment(install, bytes, fields.data));
  } catch (error) {
    return errorResponse(error);
  }
}
