import { tryOnRequest } from '@fitcheck/shared/contract';
import { tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { parseJson } from '@/lib/server/http';

/** Starts a try-on, or answers straight from the cache without spending a credit. */
export async function POST(request: Request) {
  try {
    const service = tryOnService();
    const install = await service.authenticate(request);
    const body = await parseJson(request, tryOnRequest);
    const tryOn = await service.startTryOn(install, body);
    return Response.json(tryOn, { status: tryOn.status === 'pending' ? 202 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
