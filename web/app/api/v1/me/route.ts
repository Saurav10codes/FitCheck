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

/** Delete my data: the install, its uploads, stored garment photos and try-on results. */
export async function DELETE(request: Request) {
  try {
    const service = tryOnService();
    await service.deleteInstall(await service.authenticate(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
