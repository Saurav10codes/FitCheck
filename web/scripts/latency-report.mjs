// Try-on timings from the jobs table: live renders, cache hits and failures. Read-only.
// Usage: pnpm --filter web latency
import { createClient } from '@supabase/supabase-js';

process.loadEnvFile(new URL('../.env.local', import.meta.url).pathname);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: jobs, error } = await db
  .from('tryon_jobs')
  .select('mode, cached, status, latency_ms, garment_key, created_at')
  .order('created_at');
if (error) throw new Error(error.message);

const percentile = (values, p) => {
  if (values.length === 0) return '–';
  const sorted = [...values].sort((a, b) => a - b);
  return `${(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] / 1000).toFixed(1)} s`;
};

const groups = [
  ['Live renders', (j) => j.mode === 'live' && !j.cached && j.status === 'success'],
  ['Live failures (refunded)', (j) => j.mode === 'live' && j.status === 'failed'],
  ['Live still pending', (j) => j.mode === 'live' && j.status === 'pending'],
  ['Cache hits (no credit)', (j) => j.cached],
  ['Mock renders', (j) => j.mode === 'mock' && j.status === 'success'],
];

console.log('group                      count   p50     p90     max');
for (const [label, test] of groups) {
  const matching = jobs.filter(test);
  const latencies = matching.map((j) => j.latency_ms).filter((ms) => typeof ms === 'number');
  console.log(
    `${label.padEnd(26)} ${String(matching.length).padStart(5)}   ${percentile(latencies, 50).padEnd(7)} ${percentile(latencies, 90).padEnd(7)} ${percentile(latencies, 100)}`,
  );
}

const live = jobs.filter((j) => j.mode === 'live' && !j.cached && j.status !== 'pending');
if (live.length) {
  console.log('\nlive try-ons by store:');
  const byStore = Object.groupBy(live, (j) => j.garment_key.split(':')[0]);
  for (const [store, list] of Object.entries(byStore)) {
    const ok = list.filter((j) => j.status === 'success');
    console.log(`  ${store.padEnd(8)} ${ok.length}/${list.length} ok, p50 ${percentile(ok.map((j) => j.latency_ms), 50)}`);
  }
}
