import { createGroqGenerator, createMockGenerator } from '../cards/generator';
import { CardService } from '../cards/service';
import { createLiveClothsy } from '../clothsy/live';
import { createMockClothsy, type MockState, newMockState } from '../clothsy/mock';
import { createSupabaseStore } from '../store/supabase';
import type { TryOnStore } from '../store/types';
import { TryOnService } from '../tryon-service';
import { env, parseJudgeCodes } from './env';

// Route handlers can load separate copies of this module, so mock state lives on globalThis:
// an image uploaded through one route must be visible to the others.
const shared = globalThis as typeof globalThis & { __fitcheckMockState?: MockState };

let store: TryOnStore | undefined;
let service: TryOnService | undefined;
let cards: CardService | undefined;

function getStore(): TryOnStore {
  const config = env();
  return (store ??= createSupabaseStore(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY));
}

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
    store: getStore(),
    clothsy,
    creditFloor: config.CREDIT_FLOOR,
    defaultLiveQuota: config.DEFAULT_LIVE_QUOTA,
    judgeCodes: parseJudgeCodes(config.JUDGE_CODES),
    judgeCodeMaxInstalls: config.JUDGE_CODE_MAX_INSTALLS,
  });
  return service;
}

export function cardService(): CardService {
  if (cards) return cards;
  const config = env();
  const live = (config.CARD_MODE ?? (config.GROQ_API_KEY ? 'live' : 'mock')) === 'live';
  cards = new CardService({
    store: getStore(),
    generator: live ? createGroqGenerator(config.GROQ_API_KEY ?? '', config.GROQ_MODEL) : createMockGenerator(),
  });
  return cards;
}
