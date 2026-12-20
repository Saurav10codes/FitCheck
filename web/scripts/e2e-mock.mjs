// End-to-end check of every API route: mock Clothsy, real Supabase. Cleans up after itself.
// Start the API in mock mode first (pnpm dev:web), then: pnpm --filter web e2e:mock [baseUrl]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const WEB = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const DIR = new URL('./fixtures', import.meta.url).pathname;
const BASE = process.argv[2] ?? 'http://localhost:3210';
const { createClient } = createRequire(`${WEB}/package.json`)('@supabase/supabase-js');
process.loadEnvFile(`${WEB}/.env.local`);

let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
};
const api = async (path, { token, json, form, method } = {}) => {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  let body;
  if (json) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) body = form;
  const res = await fetch(`${BASE}/api/v1${path}`, { method: method ?? (body ? 'POST' : 'GET'), headers, body });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const imageForm = (file, fields = {}) => {
  const form = new FormData();
  form.set('file', new Blob([readFileSync(`${DIR}/${file}`)], { type: 'image/jpeg' }), file);
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
};

const consent = { consentVersion: '2026-12-20', adult: true, ownPhoto: true, aiPreviewUnderstood: true };
const installIds = [];
const garmentKey = 'zara:03046272:800';

try {
  // Errors before signing in
  check('install without consent → 400', (await api('/install', { json: { ...consent, adult: false } })).status === 400);
  check('person without token → 401', (await api('/person', { form: imageForm('person.jpg') })).status === 401);

  const install = await api('/install', { json: consent });
  check('install → 201 + token', install.status === 201 && /^fc_/.test(install.body?.token ?? ''));
  const token = install.body.token;
  installIds.push(install.body.installId);

  const me = await api('/me', { token });
  if (me.body?.mode !== 'mock') {
    // Never spend credits: this check only runs against a server in mock mode.
    throw new Error(`Server is in ${me.body?.mode ?? 'unknown'} mode. Restart it with CLOTHSY_MODE=mock.`);
  }
  check('me → mock mode, 0 live try-ons', me.body?.liveRemaining === 0, JSON.stringify(me.body));

  const notImage = new FormData();
  notImage.set('file', new Blob(['<html>'], { type: 'image/jpeg' }), 'fake.jpg');
  check('person with non-image bytes → 400 UNSUPPORTED_IMAGE', (await api('/person', { token, form: notImage })).body?.code === 'UNSUPPORTED_IMAGE');

  const person = await api('/person', { token, form: imageForm('person.jpg') });
  check('person upload → hash + expiry', person.status === 200 && /^[a-f0-9]{64}$/.test(person.body?.personHash ?? ''));
  const { personHash } = person.body;

  const early = await api('/tryons', { token, json: { personHash, garmentKey } });
  check('try-on before garment upload → 409 GARMENT_EXPIRED', early.status === 409 && early.body?.code === 'GARMENT_EXPIRED');

  check('garment with bad key → 400', (await api('/garment', { token, form: imageForm('garment.jpg', { garmentKey: 'Not A Key', title: 'x' }) })).status === 400);
  const garment = await api('/garment', { token, form: imageForm('garment.jpg', { garmentKey, title: 'Short leather effect biker jacket' }) });
  check('garment upload → 200', garment.status === 200 && garment.body?.garmentKey === garmentKey);

  const started = await api('/tryons', { token, json: { personHash, garmentKey } });
  check('start → 202 pending, mock, not cached', started.status === 202 && started.body?.status === 'pending' && started.body?.mode === 'mock' && started.body?.cached === false);
  const { jobId } = started.body;
  const again = await api('/tryons', { token, json: { personHash, garmentKey } });
  check('second start while pending → same job', again.body?.jobId === jobId);

  const t0 = Date.now();
  let polls = 0;
  let done;
  while (Date.now() - t0 < 30_000) {
    polls++;
    const r = await api(`/tryons/${jobId}`, { token });
    if (r.body?.status !== 'pending') {
      done = r.body;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  check('job finishes with success + latency', done?.status === 'success' && done?.latencyMs > 0, `${polls} polls, ${done?.latencyMs} ms`);

  const result = await fetch(done.resultUrl);
  const svg = await result.text();
  check('signed result URL serves the watermarked mock', result.ok && result.headers.get('content-type')?.includes('svg') && svg.includes('MOCK PREVIEW'), result.headers.get('content-type'));

  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { count } = await db.from('tryon_cache').select('*', { count: 'exact', head: true }).eq('person_hash', personHash);
  check('mock result did not enter the cache', count === 0);
  const { data: personRow } = await db.from('person_images').select('*').eq('person_hash', personHash).single();
  check('server kept only the hash and Clothsy id for the photo', personRow && !('bytes' in personRow) && personRow.clothsy_image_id.startsWith('img_mock_'));

  // Another install can't see this job
  const other = await api('/install', { json: consent });
  installIds.push(other.body.installId);
  check("another install can't read the job → 404", (await api(`/tryons/${jobId}`, { token: other.body.token })).status === 404);
  check("another install can't use this photo hash → 409 PERSON_EXPIRED", (await api('/tryons', { token: other.body.token, json: { personHash, garmentKey } })).body?.code === 'PERSON_EXPIRED');
  check('malformed job id → 404', (await api('/tryons/not-a-uuid', { token })).status === 404);
} catch (error) {
  failures++;
  console.log('FAIL  unexpected error:', error);
} finally {
  // Remove everything this run created: rows cascade from installs; storage objects by prefix.
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const bucket = db.storage.from('fitcheck');
  const paths = [];
  for (const id of installIds) {
    const { data: hashes } = await db.from('person_images').select('person_hash').eq('install_id', id);
    for (const { person_hash } of hashes ?? []) {
      const { data } = await bucket.list(`results/${person_hash}`);
      paths.push(...(data ?? []).map((f) => `results/${person_hash}/${f.name}`));
    }
    const { data } = await bucket.list(`garments/${id}`);
    paths.push(...(data ?? []).map((f) => `garments/${id}/${f.name}`));
  }
  if (paths.length) await bucket.remove(paths);
  if (installIds.length) await db.from('installs').delete().in('id', installIds);
  const left = await Promise.all(['installs', 'person_images', 'garment_images', 'tryon_jobs'].map(async (t) => (await db.from(t).select('*', { count: 'exact', head: true })).count));
  console.log(`cleanup: removed ${paths.length} stored objects and ${installIds.length} installs; rows left: ${left.join('/')}`);
}
console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
process.exit(failures ? 1 : 0);
