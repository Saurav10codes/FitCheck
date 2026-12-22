import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { Install, Job, TryOnStore } from './types';

const BUCKET = 'fitcheck';

/** Supabase-backed store. Uses the secret key, so it must only ever run on the server. */
export function createSupabaseStore(url: string, secretKey: string): TryOnStore {
  const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

  return {
    async createInstall({ tokenHash, consentVersion, liveRemaining }) {
      const { data, error } = await db
        .from('installs')
        .insert({ token_hash: tokenHash, consent_version: consentVersion, live_remaining: liveRemaining })
        .select()
        .single();
      return toInstall(check(data, error));
    },
    async findInstallByTokenHash(tokenHash) {
      const { data, error } = await db.from('installs').select().eq('token_hash', tokenHash).maybeSingle();
      const row = check(data, error);
      return row ? toInstall(row) : null;
    },
    async consumeLiveTryOn(installId) {
      const { data, error } = await db.rpc('consume_live_try_on', { p_install: installId });
      return check(data, error) === true;
    },
    async refundLiveTryOn(installId) {
      const { error } = await db.rpc('refund_live_try_on', { p_install: installId });
      check(null, error);
    },
    async redeemJudgeCode(installId, codeHash, bonus, maxInstalls) {
      const { data, error } = await db.rpc('redeem_judge_code', {
        p_install: installId,
        p_code_hash: codeHash,
        p_bonus: bonus,
        p_max_installs: maxInstalls,
      });
      return check(data, error) as number;
    },

    async upsertPersonImage(row) {
      const { error } = await db.from('person_images').upsert({
        install_id: row.installId,
        person_hash: row.personHash,
        clothsy_image_id: row.clothsyImageId,
        expires_at: row.expiresAt,
      });
      check(null, error);
    },
    async findPersonImage(installId, personHash) {
      const { data, error } = await db
        .from('person_images')
        .select()
        .eq('install_id', installId)
        .eq('person_hash', personHash)
        .maybeSingle();
      const row = check(data, error);
      return row
        ? { installId, personHash, clothsyImageId: row.clothsy_image_id, expiresAt: row.expires_at }
        : null;
    },
    async upsertGarmentImage(row) {
      const { error } = await db.from('garment_images').upsert({
        install_id: row.installId,
        garment_key: row.garmentKey,
        title: row.title,
        storage_path: row.storagePath,
        clothsy_image_id: row.clothsyImageId,
        expires_at: row.expiresAt,
      });
      check(null, error);
    },
    async findGarmentImage(installId, garmentKey) {
      const { data, error } = await db
        .from('garment_images')
        .select()
        .eq('install_id', installId)
        .eq('garment_key', garmentKey)
        .maybeSingle();
      const row = check(data, error);
      return row
        ? {
            installId,
            garmentKey,
            title: row.title,
            storagePath: row.storage_path,
            clothsyImageId: row.clothsy_image_id,
            expiresAt: row.expires_at,
          }
        : null;
    },
    async expireImages(installId, personHash, garmentKey) {
      const expired = new Date().toISOString();
      const people = await db
        .from('person_images')
        .update({ expires_at: expired })
        .eq('install_id', installId)
        .eq('person_hash', personHash);
      check(null, people.error);
      const garments = await db
        .from('garment_images')
        .update({ expires_at: expired })
        .eq('install_id', installId)
        .eq('garment_key', garmentKey);
      check(null, garments.error);
    },

    async findCachedResult(personHash, garmentKey) {
      const { data, error } = await db
        .from('tryon_cache')
        .select('storage_path')
        .eq('person_hash', personHash)
        .eq('garment_key', garmentKey)
        .maybeSingle();
      return check(data, error)?.storage_path ?? null;
    },
    async saveCachedResult(personHash, garmentKey, storagePath) {
      const { error } = await db
        .from('tryon_cache')
        .upsert({ person_hash: personHash, garment_key: garmentKey, storage_path: storagePath });
      check(null, error);
    },

    async createJob(job) {
      const { data, error } = await db
        .from('tryon_jobs')
        .insert({
          install_id: job.installId,
          person_hash: job.personHash,
          garment_key: job.garmentKey,
          mode: job.mode,
          cached: job.cached,
          clothsy_id: job.clothsyId,
          status: job.status,
          storage_path: job.storagePath ?? null,
          finished_at: job.status === 'pending' ? null : new Date().toISOString(),
        })
        .select()
        .single();
      return toJob(check(data, error));
    },
    async findJob(installId, jobId) {
      const { data, error } = await db
        .from('tryon_jobs')
        .select()
        .eq('id', jobId)
        .eq('install_id', installId)
        .maybeSingle();
      const row = check(data, error);
      return row ? toJob(row) : null;
    },
    async findPendingJob(installId, personHash, garmentKey) {
      const { data, error } = await db
        .from('tryon_jobs')
        .select()
        .eq('install_id', installId)
        .eq('person_hash', personHash)
        .eq('garment_key', garmentKey)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      const row = check(data, error);
      return row ? toJob(row) : null;
    },
    async claimPoll(jobId, minIntervalMs) {
      const { data, error } = await db.rpc('claim_tryon_poll', { p_job: jobId, p_min_interval_ms: minIntervalMs });
      return check(data, error) === true;
    },
    async countPendingJobs() {
      // Jobs nobody has polled for 10 minutes are abandoned; they don't slow down live ones.
      const since = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count, error } = await db
        .from('tryon_jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
        .gte('created_at', since);
      check(null, error);
      return count ?? 0;
    },
    async finishJob(jobId, outcome) {
      const patch: Record<string, unknown> = {
        status: outcome.status,
        message: outcome.message ?? null,
        latency_ms: outcome.latencyMs,
        finished_at: new Date().toISOString(),
      };
      if (outcome.storagePath) patch.storage_path = outcome.storagePath;
      const { data, error } = await db.from('tryon_jobs').update(patch).eq('id', jobId).select().single();
      return toJob(check(data, error));
    },

    async deleteInstallData(installId) {
      const { data: people, error } = await db.from('person_images').select('person_hash').eq('install_id', installId);
      const hashes = (check(people, error) ?? []).map((row: { person_hash: string }) => row.person_hash);

      const bucket = db.storage.from(BUCKET);
      const paths: string[] = [];
      for (const folder of [`garments/${installId}`, ...hashes.map((hash) => `results/${hash}`)]) {
        const { data: files, error: listError } = await bucket.list(folder, { limit: 1000 });
        if (listError) throw new Error(`Storage list failed: ${listError.message}`);
        paths.push(...(files ?? []).map((file) => `${folder}/${file.name}`));
      }
      if (paths.length) {
        const { error: removeError } = await bucket.remove(paths);
        if (removeError) throw new Error(`Storage remove failed: ${removeError.message}`);
      }
      if (hashes.length) {
        // Everything made from these photos goes, on any install (a reinstall reuses the same photo),
        // so no try-on is left pointing at a deleted result.
        check(null, (await db.from('tryon_cache').delete().in('person_hash', hashes)).error);
        check(null, (await db.from('tryon_jobs').delete().in('person_hash', hashes)).error);
        check(null, (await db.from('person_images').delete().in('person_hash', hashes)).error);
      }
      // This install's remaining rows (garment uploads, redemptions) cascade from it.
      check(null, (await db.from('installs').delete().eq('id', installId)).error);
    },

    async findCard(cacheKey) {
      const { data, error } = await db.from('decision_cards').select('payload').eq('cache_key', cacheKey).maybeSingle();
      return (check(data, error)?.payload as unknown) ?? null;
    },
    async saveCard(cacheKey, kind, payload, model, promptVersion) {
      const { error } = await db
        .from('decision_cards')
        .upsert({ cache_key: cacheKey, kind, payload, model, prompt_version: promptVersion });
      check(null, error);
    },

    async putObject(path, bytes, contentType) {
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true });
      if (error) throw new Error(`Storage upload failed: ${error.message}`);
    },
    async signedUrl(path, ttlSeconds) {
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, ttlSeconds);
      if (error || !data) throw new Error(`Signing failed: ${error?.message ?? 'no URL'}`);
      return data.signedUrl;
    },
  };
}

function check<T>(data: T, error: PostgrestError | null): T {
  if (error) throw new Error(`Database error: ${error.message}`);
  return data;
}

// Rows come back untyped (no generated Supabase types yet); map them in one place.
interface InstallRow {
  id: string;
  live_remaining: number;
  is_judge: boolean;
}

interface JobRow {
  id: string;
  install_id: string;
  person_hash: string;
  garment_key: string;
  mode: Job['mode'];
  cached: boolean;
  clothsy_id: string | null;
  status: Job['status'];
  message: string | null;
  storage_path: string | null;
  latency_ms: number | null;
  created_at: string;
}

function toInstall(row: InstallRow): Install {
  return { id: row.id, liveRemaining: row.live_remaining, isJudge: row.is_judge };
}

function toJob(row: JobRow): Job {
  return {
    id: row.id,
    installId: row.install_id,
    personHash: row.person_hash,
    garmentKey: row.garment_key,
    mode: row.mode,
    cached: row.cached,
    clothsyId: row.clothsy_id,
    status: row.status,
    message: row.message,
    storagePath: row.storage_path,
    latencyMs: row.latency_ms,
    createdAt: row.created_at,
  };
}
