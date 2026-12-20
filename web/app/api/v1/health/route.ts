import { connection } from 'next/server';

/**
 * Liveness check for the extension (Day-1 spike e). connection() keeps it request-time:
 * with Cache Components on, a GET handler without request data would be prerendered at build.
 */
export async function GET() {
  await connection();
  return Response.json({
    ok: true,
    service: 'fitcheck-web',
    clothsyMode: process.env.CLOTHSY_MODE ?? 'mock',
    time: new Date().toISOString(),
  });
}
