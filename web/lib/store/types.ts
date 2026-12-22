export interface Install {
  id: string;
  liveRemaining: number;
  isJudge: boolean;
}

export interface PersonImage {
  installId: string;
  personHash: string;
  clothsyImageId: string;
  expiresAt: string;
}

export interface GarmentImage {
  installId: string;
  garmentKey: string;
  title: string;
  storagePath: string;
  clothsyImageId: string;
  expiresAt: string;
}

export interface Job {
  id: string;
  installId: string;
  personHash: string;
  garmentKey: string;
  mode: 'mock' | 'live';
  cached: boolean;
  clothsyId: string | null;
  status: 'pending' | 'success' | 'failed';
  message: string | null;
  storagePath: string | null;
  latencyMs: number | null;
  createdAt: string;
}

export type NewJob = Pick<Job, 'installId' | 'personHash' | 'garmentKey' | 'mode' | 'cached' | 'clothsyId' | 'status'> & {
  storagePath?: string | null;
};

export interface JobOutcome {
  status: 'success' | 'failed';
  message?: string;
  storagePath?: string;
  latencyMs: number;
}

/** Database rows and stored objects behind the try-on service (Supabase in production, memory in tests). */
export interface TryOnStore {
  createInstall(input: { tokenHash: string; consentVersion: string; liveRemaining: number }): Promise<Install>;
  findInstallByTokenHash(tokenHash: string): Promise<Install | null>;
  /** Atomically takes one live try-on; false when none are left. */
  consumeLiveTryOn(installId: string): Promise<boolean>;
  refundLiveTryOn(installId: string): Promise<void>;
  /**
   * Adds `bonus` live try-ons and judge status, once per install and code, for at most `maxInstalls`
   * installs per code. Returns the install's live try-ons left, or -1 when the code is used up.
   */
  redeemJudgeCode(installId: string, codeHash: string, bonus: number, maxInstalls: number): Promise<number>;

  upsertPersonImage(row: PersonImage): Promise<void>;
  findPersonImage(installId: string, personHash: string): Promise<PersonImage | null>;
  upsertGarmentImage(row: GarmentImage): Promise<void>;
  findGarmentImage(installId: string, garmentKey: string): Promise<GarmentImage | null>;
  /** Marks both Clothsy uploads expired, so the next try-on asks for fresh uploads. */
  expireImages(installId: string, personHash: string, garmentKey: string): Promise<void>;

  findCachedResult(personHash: string, garmentKey: string): Promise<string | null>;
  saveCachedResult(personHash: string, garmentKey: string, storagePath: string): Promise<void>;

  createJob(job: NewJob): Promise<Job>;
  findJob(installId: string, jobId: string): Promise<Job | null>;
  findPendingJob(installId: string, personHash: string, garmentKey: string): Promise<Job | null>;
  /** True for exactly one caller per `minIntervalMs`: that caller polls Clothsy. */
  claimPoll(jobId: string, minIntervalMs: number): Promise<boolean>;
  countPendingJobs(): Promise<number>;
  finishJob(jobId: string, outcome: JobOutcome): Promise<Job>;

  /**
   * Delete my data: the install with its uploads, jobs and redemptions, its stored garment photos, and
   * everything made from its photos on any install (results, cache, jobs, photo uploads), since a
   * reinstall reuses the same photo. Decision Cards are about products, not people.
   */
  deleteInstallData(installId: string): Promise<void>;

  /** Cached Decision Cards and verdicts, by content hash. */
  findCard(cacheKey: string): Promise<unknown | null>;
  saveCard(cacheKey: string, kind: 'card' | 'verdict', payload: unknown, model: string, promptVersion: string): Promise<void>;

  putObject(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  signedUrl(path: string, ttlSeconds: number): Promise<string>;
}
