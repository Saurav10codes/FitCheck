import { tryOnService } from '@/lib/server/context';
import { ApiError, errorResponse } from '@/lib/server/errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Try-on status. Clothsy is polled at most once per interval per job; other calls get the stored status. */
export async function GET(request: Request, ctx: RouteContext<'/api/v1/tryons/[id]'>) {
  try {
    const service = tryOnService();
    const install = await service.authenticate(request);
    const { id } = await ctx.params;
    if (!UUID.test(id)) throw new ApiError(404, 'NOT_FOUND', 'Unknown try-on.');
    return Response.json(await service.getTryOn(install, id));
  } catch (error) {
    return errorResponse(error);
  }
}
