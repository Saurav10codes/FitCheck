// Day-1 spike (d): confirms the Clothsy API key works and prints the credit balance.
// GET /account is free; this script never starts a try-on.
// Usage: put CLOTHSY_API_KEY in web/.env.local (never commit it), then run
//   pnpm --filter web check:clothsy
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env.local', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const key = process.env.CLOTHSY_API_KEY;
if (!key) {
  console.error('CLOTHSY_API_KEY is not set. Add it to web/.env.local (never commit that file), then run this again.');
  process.exit(1);
}

try {
  const res = await fetch('https://api.clothsyai.fabricvton.com/api/v1/account', {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Clothsy GET /account failed: HTTP ${res.status} ${body.code ?? ''} ${body.error ?? ''}`.trim());
    process.exit(1);
  }
  console.log(`Clothsy key works. Credits left: ${body.credits} (scope: ${body.scope}).`);
} catch (error) {
  console.error(`Could not reach Clothsy: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
