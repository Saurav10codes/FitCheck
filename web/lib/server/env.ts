import { z } from 'zod';

const schema = z
  .object({
    /** mock never calls Clothsy; live spends credits. */
    CLOTHSY_MODE: z.enum(['mock', 'live']).default('mock'),
    CLOTHSY_API_KEY: z.string().optional(),
    /** Fixed mock latency in ms (default: random 8–25 s, like Clothsy). */
    CLOTHSY_MOCK_LATENCY_MS: z.coerce.number().int().min(0).optional(),
    SUPABASE_URL: z.url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
    /** Live try-ons stop for non-judge installs once Clothsy credits fall to this many. */
    CREDIT_FLOOR: z.coerce.number().int().min(0).default(6),
    /** Live try-ons a new install gets. 0 on the public build: cache hits and mock only. */
    DEFAULT_LIVE_QUOTA: z.coerce.number().int().min(0).default(0),
  })
  .refine((env) => env.CLOTHSY_MODE !== 'live' || !!env.CLOTHSY_API_KEY, {
    message: 'CLOTHSY_API_KEY is required when CLOTHSY_MODE=live',
    path: ['CLOTHSY_API_KEY'],
  });

export type Env = z.infer<typeof schema>;

let parsed: Env | undefined;

/** Read lazily so `next build` works without secrets. */
export function env(): Env {
  return (parsed ??= schema.parse(process.env));
}
