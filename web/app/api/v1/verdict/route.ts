import { verdictRequest } from '@fitcheck/shared/contract';
import { cardService, tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { parseJson } from '@/lib/server/http';

/** Which of two or three pinned items to buy, citing their Decision Cards (cached by content). */
export async function POST(request: Request) {
  try {
    await tryOnService().authenticate(request);
    const body = await parseJson(request, verdictRequest);
    return Response.json(await cardService().verdict(body));
  } catch (error) {
    return errorResponse(error);
  }
}
