import { randomUUID } from 'node:crypto';
import type { GarmentImage, Install, Job, PersonImage, TryOnStore } from './types';

/** In-memory store for tests. `now` drives the poll-claim timing. */
export function createMemoryStore(now: () => number = Date.now) {
  const installs = new Map<string, Install & { tokenHash: string }>();
  const people = new Map<string, PersonImage>();
  const garments = new Map<string, GarmentImage>();
  const cache = new Map<string, string>();
  const jobs = new Map<string, Job>();
  const lastPolled = new Map<string, number>();
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const redemptions = new Map<string, Set<string>>();
  const cards = new Map<string, unknown>();
  const key = (...parts: string[]) => parts.join('|');

  const store: TryOnStore = {
    async createInstall({ tokenHash, liveRemaining }) {
      const install = { id: randomUUID(), liveRemaining, isJudge: false, tokenHash };
      installs.set(install.id, install);
      return { id: install.id, liveRemaining, isJudge: false };
    },
    async findInstallByTokenHash(tokenHash) {
      const found = [...installs.values()].find((install) => install.tokenHash === tokenHash);
      return found ? { id: found.id, liveRemaining: found.liveRemaining, isJudge: found.isJudge } : null;
    },
    async consumeLiveTryOn(installId) {
      const install = installs.get(installId);
      if (!install || install.liveRemaining <= 0) return false;
      install.liveRemaining--;
      return true;
    },
    async refundLiveTryOn(installId) {
      const install = installs.get(installId);
      if (install) install.liveRemaining++;
    },
    async redeemJudgeCode(installId, codeHash, bonus, maxInstalls) {
      const install = installs.get(installId);
      if (!install) throw new Error(`Unknown install ${installId}`);
      const used = redemptions.get(codeHash) ?? new Set<string>();
      if (!used.has(installId)) {
        if (used.size >= maxInstalls) return -1;
        used.add(installId);
        redemptions.set(codeHash, used);
        install.liveRemaining += bonus;
        install.isJudge = true;
      }
      return install.liveRemaining;
    },

    async upsertPersonImage(row) {
      people.set(key(row.installId, row.personHash), row);
    },
    async findPersonImage(installId, personHash) {
      return people.get(key(installId, personHash)) ?? null;
    },
    async upsertGarmentImage(row) {
      garments.set(key(row.installId, row.garmentKey), row);
    },
    async findGarmentImage(installId, garmentKey) {
      return garments.get(key(installId, garmentKey)) ?? null;
    },
    async expireImages(installId, personHash, garmentKey) {
      const expired = new Date(now()).toISOString();
      const person = people.get(key(installId, personHash));
      const garment = garments.get(key(installId, garmentKey));
      if (person) person.expiresAt = expired;
      if (garment) garment.expiresAt = expired;
    },

    async findCachedResult(personHash, garmentKey) {
      return cache.get(key(personHash, garmentKey)) ?? null;
    },
    async saveCachedResult(personHash, garmentKey, storagePath) {
      cache.set(key(personHash, garmentKey), storagePath);
    },

    async createJob(input) {
      const job: Job = {
        ...input,
        storagePath: input.storagePath ?? null,
        id: randomUUID(),
        message: null,
        latencyMs: null,
        createdAt: new Date(now()).toISOString(),
      };
      jobs.set(job.id, job);
      return { ...job };
    },
    async findJob(installId, jobId) {
      const job = jobs.get(jobId);
      return job && job.installId === installId ? { ...job } : null;
    },
    async findPendingJob(installId, personHash, garmentKey) {
      const job = [...jobs.values()].find(
        (j) => j.installId === installId && j.personHash === personHash && j.garmentKey === garmentKey && j.status === 'pending',
      );
      return job ? { ...job } : null;
    },
    async claimPoll(jobId, minIntervalMs) {
      const job = jobs.get(jobId);
      const last = lastPolled.get(jobId);
      if (!job || job.status !== 'pending' || (last !== undefined && now() - last < minIntervalMs)) return false;
      lastPolled.set(jobId, now());
      return true;
    },
    async countPendingJobs() {
      return [...jobs.values()].filter((job) => job.status === 'pending').length;
    },
    async finishJob(jobId, outcome) {
      const job = jobs.get(jobId);
      if (!job) throw new Error(`Unknown job ${jobId}`);
      Object.assign(job, {
        status: outcome.status,
        message: outcome.message ?? null,
        storagePath: outcome.storagePath ?? job.storagePath,
        latencyMs: outcome.latencyMs,
      });
      return { ...job };
    },

    async deleteInstallData(installId) {
      const hashes = [...people.values()].filter((p) => p.installId === installId).map((p) => p.personHash);
      for (const path of [...objects.keys()]) {
        if (path.startsWith(`garments/${installId}/`) || hashes.some((h) => path.startsWith(`results/${h}/`))) objects.delete(path);
      }
      for (const key of [...cache.keys()]) if (hashes.some((h) => key.startsWith(`${h}|`))) cache.delete(key);
      // Everything made from these photos goes, on any install (a reinstall reuses the same photo).
      for (const [key, row] of people) if (row.installId === installId || hashes.includes(row.personHash)) people.delete(key);
      for (const [key, row] of garments) if (row.installId === installId) garments.delete(key);
      for (const [id, job] of jobs) if (job.installId === installId || hashes.includes(job.personHash)) jobs.delete(id);
      installs.delete(installId);
    },

    async findCard(cacheKey) {
      return cards.get(cacheKey) ?? null;
    },
    async saveCard(cacheKey, _kind, payload) {
      cards.set(cacheKey, payload);
    },

    async putObject(path, bytes, contentType) {
      objects.set(path, { bytes, contentType });
    },
    async signedUrl(path) {
      if (!objects.has(path)) throw new Error(`No object at ${path}`);
      return `memory://${path}`;
    },
  };

  return { store, objects, installs, cache, cards };
}
