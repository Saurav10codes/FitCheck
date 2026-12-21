import { tryOnService } from '@/lib/server/context';
import { env } from '@/lib/server/env';
import { errorResponse } from '@/lib/server/errors';

/** Daily Vercel cron (web/vercel.json): keeps the free Supabase project active through judging. */
export async function GET(request: Request) {
  try {
    const secret = env().CRON_SECRET;
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
      return new Response(null, { status: 401 });
    }
    return Response.json({ ok: true, pendingJobs: await tryOnService().keepAlive() });
  } catch (error) {
    return errorResponse(error);
  }
}
