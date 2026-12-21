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
    /** Access codes for judges and the owner: `CODE:liveTryOns,CODE2:liveTryOns`. */
    JUDGE_CODES: z.string().default(''),
    /** How many installs may redeem one code (a judge may reinstall once). */
    JUDGE_CODE_MAX_INSTALLS: z.coerce.number().int().min(1).default(2),
    /** Decision Cards: live calls Groq; mock writes labelled placeholders. Default: live when a key is set. */
    CARD_MODE: z.enum(['mock', 'live']).optional(),
    GROQ_API_KEY: z.string().optional(),
    /** Needs image input and strict JSON-schema output on Groq. */
    GROQ_MODEL: z.string().default('qwen/qwen3.8-27b'),
    /** Vercel sends it as a Bearer token on cron requests; the keep-alive route requires it. */
    CRON_SECRET: z.string().optional(),
  })
  .refine((env) => env.CLOTHSY_MODE !== 'live' || !!env.CLOTHSY_API_KEY, {
    message: 'CLOTHSY_API_KEY is required when CLOTHSY_MODE=live',
    path: ['CLOTHSY_API_KEY'],
  })
  .refine((env) => env.CARD_MODE !== 'live' || !!env.GROQ_API_KEY, {
    message: 'GROQ_API_KEY is required when CARD_MODE=live',
    path: ['GROQ_API_KEY'],
  });

export type Env = z.infer<typeof schema>;

/** Parses `CODE:liveTryOns,…` into code (upper case) → live try-ons. Malformed entries are an error. */
export function parseJudgeCodes(raw: string): Map<string, number> {
  const codes = new Map<string, number>();
  for (const entry of raw.split(',').map((part) => part.trim()).filter(Boolean)) {
    const match = /^([A-Za-z0-9-]{8,64}):(\d{1,3})$/.exec(entry);
    if (!match?.[1] || !match[2] || Number(match[2]) < 1) {
      throw new Error('JUDGE_CODES entries must look like CODE:3 (code of 8–64 letters, digits or dashes).');
    }
    codes.set(match[1].toUpperCase(), Number(match[2]));
  }
  return codes;
}

let parsed: Env | undefined;

/** Read lazily so `next build` works without secrets. */
export function env(): Env {
  return (parsed ??= schema.parse(process.env));
}
