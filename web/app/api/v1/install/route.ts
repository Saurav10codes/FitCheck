import { installRequest } from '@fitcheck/shared/contract';
import { tryOnService } from '@/lib/server/context';
import { errorResponse } from '@/lib/server/errors';
import { parseJson } from '@/lib/server/http';

/** Records the onboarding consent and issues the install token. */
export async function POST(request: Request) {
  try {
    const consent = await parseJson(request, installRequest);
    return Response.json(await tryOnService().createInstall(consent.consentVersion), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
