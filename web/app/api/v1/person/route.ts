import { tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { readImageForm } from '@/lib/server/http';

/** Uploads the shopper photo to Clothsy. The server keeps its hash and Clothsy id, never the photo. */
export async function POST(request: Request) {
  try {
    const service = tryOnService();
    const install = await service.authenticate(request);
    const { bytes } = await readImageForm(request);
    return Response.json(await service.uploadPerson(install, bytes));
  } catch (error) {
    return errorResponse(error);
  }
}
