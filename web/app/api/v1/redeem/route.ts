import { redeemRequest } from '@fitcheck/shared/contract';
import { tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { parseJson } from '@/lib/server/http';

/** Redeems a judge or owner access code for live try-ons. */
export async function POST(request: Request) {
  try {
    const service = tryOnService();
    const install = await service.authenticate(request);
    const { code } = await parseJson(request, redeemRequest);
    return Response.json(await service.redeem(install, code));
  } catch (error) {
    return errorResponse(error);
  }
}
