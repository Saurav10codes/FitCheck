import { cardRequest } from '@fitcheck/shared/contract';
import { cardService, tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { parseJson } from '@/lib/server/http';

/** The Decision Card for one product, from its page text and garment photo (cached by content). */
export async function POST(request: Request) {
  try {
    const install = await tryOnService().authenticate(request);
    const body = await parseJson(request, cardRequest);
    return Response.json(await cardService().card(install, body));
  } catch (error) {
    return errorResponse(error);
  }
}
