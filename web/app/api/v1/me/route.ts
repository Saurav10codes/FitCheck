import { tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';

/** The install's mode and remaining live try-ons. */
export async function GET(request: Request) {
  try {
    const service = tryOnService();
    return Response.json(service.me(await service.authenticate(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
