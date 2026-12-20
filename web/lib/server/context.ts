import { createLiveClothsy } from '../clothsy/live';
import { createMockClothsy, type MockState, newMockState } from '../clothsy/mock';
import { createSupabaseStore } from '../store/supabase';
import { TryOnService } from '../tryon-service';
import { env, parseJudgeCodes } from './env';

// Route handlers can load separate copies of this module, so mock state lives on globalThis:
// an image uploaded through one route must be visible to the others.
const shared = globalThis as typeof globalThis & { __fitcheckMockState?: MockState };

let service: TryOnService | undefined;

export function tryOnService(): TryOnService {
  if (service) return service;
  const config = env();
  const clothsy =
    config.CLOTHSY_MODE === 'live'
      ? createLiveClothsy(config.CLOTHSY_API_KEY ?? '')
      : createMockClothsy({
          latencyMs: config.CLOTHSY_MOCK_LATENCY_MS,
          state: (shared.__fitcheckMockState ??= newMockState()),
        });
  service = new TryOnService({
    store: createSupabaseStore(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY),
    clothsy,
    creditFloor: config.CREDIT_FLOOR,
    defaultLiveQuota: config.DEFAULT_LIVE_QUOTA,
    judgeCodes: parseJudgeCodes(config.JUDGE_CODES),
    judgeCodeMaxInstalls: config.JUDGE_CODE_MAX_INSTALLS,
  });
  return service;
}
