import { API_BASE_URL } from './config';
import type { ApiCheckResult } from './messages';

/**
 * Calls the API health route with an Authorization header. A web page could only send that
 * after a CORS preflight, so success proves extension contexts reach the API through
 * host_permissions alone (docs/PLAN.md §4).
 */
export async function checkApi(from: ApiCheckResult['from']): Promise<ApiCheckResult> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/health`, {
      headers: { Authorization: 'Bearer spike-check' },
    });
    const body: unknown = await res.json().catch(() => null);
    return { from, ok: res.ok, status: res.status, body, ms: ms() };
  } catch (error) {
    return { from, ok: false, error: error instanceof Error ? error.message : String(error), ms: ms() };
  }
}
