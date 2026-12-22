import { describe, expect, it, vi } from 'vitest';
import { createMockClothsy } from './clothsy/mock';
import { type ClothsyClient, ClothsyFailure } from './clothsy/types';
import { parseJudgeCodes } from './server/env';
import { createMemoryStore } from './store/memory';
import { idempotencyKey, TryOnService } from './tryon-service';

const PERSON = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const GARMENT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
const GARMENT_KEY = 'zara:03046272:800';
const HOUR = 60 * 60 * 1000;

async function setup({
  mode = 'mock' as 'mock' | 'live',
  liveQuota = 0,
  credits = 100,
  creditFloor = 6,
  title = 'Leather effect biker jacket',
} = {}) {
  let clock = Date.parse('2026-12-21T10:00:00Z');
  const now = () => clock;
  const memory = createMemoryStore(now);
  const clothsy: ClothsyClient = {
    ...createMockClothsy({ latencyMs: 10_000, now }),
    mode,
    credits: async () => credits,
  };
  const calls = {
    upload: vi.spyOn(clothsy, 'uploadImage'),
    create: vi.spyOn(clothsy, 'createTryOn'),
    poll: vi.spyOn(clothsy, 'getTryOn'),
  };
  const service = new TryOnService({
    store: memory.store,
    clothsy,
    creditFloor,
    defaultLiveQuota: liveQuota,
    judgeCodes: parseJudgeCodes('JUDGE-ALPHA-7Q2:3,owner-demo-k9x4:10'),
    judgeCodeMaxInstalls: 2,
    now,
  });

  const { token } = await service.createInstall();
  const signIn = () =>
    service.authenticate(new Request('http://test/api', { headers: { authorization: `Bearer ${token}` } }));
  const install = await signIn();
  const { personHash } = await service.uploadPerson(install, PERSON);
  await service.uploadGarment(install, GARMENT, { garmentKey: GARMENT_KEY, title });
  const request = { personHash, garmentKey: GARMENT_KEY };

  return {
    service,
    memory,
    calls,
    install,
    signIn,
    request,
    clothsy,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('TryOnService', () => {
  it('runs a mock try-on to a stored, watermarked result that never enters the cache', async () => {
    const { service, install, request, advance, memory } = await setup();
    const started = await service.startTryOn(install, request);
    expect(started).toMatchObject({ status: 'pending', mode: 'mock', cached: false });

    expect((await service.getTryOn(install, started.jobId)).status).toBe('pending');
    advance(10_000);
    const done = await service.getTryOn(install, started.jobId);
    expect(done).toMatchObject({ status: 'success', mode: 'mock', latencyMs: 10_000 });
    expect(done.resultUrl).toMatch(/^memory:\/\/results\/.+\/mock-.+\.svg$/);
    expect(memory.cache.size).toBe(0);
  });

  it('serves a repeat live try-on from the cache with zero Clothsy calls', async () => {
    const { service, install, request, advance, calls, signIn } = await setup({ mode: 'live', liveQuota: 2 });
    const first = await service.startTryOn(install, request);
    advance(10_000);
    await service.getTryOn(install, first.jobId);
    const before = { create: calls.create.mock.calls.length, poll: calls.poll.mock.calls.length, upload: calls.upload.mock.calls.length };

    const again = await service.startTryOn(install, request);
    expect(again).toMatchObject({ status: 'success', mode: 'live', cached: true });
    expect(again.resultUrl).toMatch(/^memory:\/\/results\//);
    expect(calls.create.mock.calls.length).toBe(before.create);
    expect(calls.poll.mock.calls.length).toBe(before.poll);
    expect(calls.upload.mock.calls.length).toBe(before.upload);
    expect((await signIn()).liveRemaining).toBe(1);
  });

  it('sends a deterministic idempotency key built from the two Clothsy image ids', async () => {
    const { service, install, request, calls } = await setup();
    await service.startTryOn(install, request);
    const input = calls.create.mock.calls[0]?.[0];
    expect(input?.idempotencyKey).toBe(idempotencyKey(input!.personImageId, input!.garmentImageId));
    expect(input?.idempotencyKey).toMatch(/^[a-f0-9]{64}$/);
    expect(idempotencyKey('img_a', 'img_b')).toBe(idempotencyKey('img_a', 'img_b'));
  });

  it('polls Clothsy at most once per interval, however often the panel asks', async () => {
    const { service, install, request, calls, advance } = await setup();
    const { jobId } = await service.startTryOn(install, request);
    await service.getTryOn(install, jobId);
    await service.getTryOn(install, jobId);
    await service.getTryOn(install, jobId);
    expect(calls.poll).toHaveBeenCalledTimes(1);
    advance(3_000);
    await service.getTryOn(install, jobId);
    expect(calls.poll).toHaveBeenCalledTimes(2);
  });

  it('returns the in-flight job instead of starting a second one', async () => {
    const { service, install, request, calls } = await setup();
    const first = await service.startTryOn(install, request);
    const second = await service.startTryOn(install, request);
    expect(second.jobId).toBe(first.jobId);
    expect(calls.create).toHaveBeenCalledTimes(1);
  });

  it('refuses live try-ons when the install has no quota left', async () => {
    const { service, install, request, calls } = await setup({ mode: 'live', liveQuota: 0 });
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({ status: 403, code: 'QUOTA_EXCEEDED' });
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('pauses live try-ons at the credit floor, except for judges', async () => {
    const { service, install, request, calls, memory, signIn } = await setup({ mode: 'live', liveQuota: 1, credits: 6 });
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({ status: 503, code: 'DEMO_MODE' });
    expect(calls.create).not.toHaveBeenCalled();

    memory.installs.get(install.id)!.isJudge = true;
    await expect(service.startTryOn(await signIn(), request)).resolves.toMatchObject({ status: 'pending' });
  });

  it('gives the quota back when a live try-on fails', async () => {
    const { service, install, request, advance, signIn } = await setup({
      mode: 'live',
      liveQuota: 1,
      title: 'Jacket [mock:fail]',
    });
    const { jobId } = await service.startTryOn(install, request);
    expect((await signIn()).liveRemaining).toBe(0);
    advance(10_000);
    expect(await service.getTryOn(install, jobId)).toMatchObject({ status: 'failed' });
    expect((await signIn()).liveRemaining).toBe(1);
  });

  it('maps a rejected photo to a 422 and gives the quota back', async () => {
    const { service, install, request, signIn } = await setup({
      mode: 'live',
      liveQuota: 1,
      title: 'Jacket [mock:person-rejected]',
    });
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({
      status: 422,
      code: 'PERSON_PHOTO_REJECTED',
    });
    expect((await signIn()).liveRemaining).toBe(1);
  });

  it('asks for a fresh photo upload once the Clothsy upload is about to expire', async () => {
    const { service, install, request, advance } = await setup();
    advance(24 * HOUR - 60_000);
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({ status: 409, code: 'PERSON_EXPIRED' });
  });

  it('rejects non-images and reuses a fresh photo upload', async () => {
    const { service, install, calls } = await setup();
    await expect(service.uploadPerson(install, new TextEncoder().encode('<html>'))).rejects.toMatchObject({
      status: 400,
      code: 'UNSUPPORTED_IMAGE',
    });
    const uploadsBefore = calls.upload.mock.calls.length;
    await service.uploadPerson(install, PERSON);
    expect(calls.upload.mock.calls.length).toBe(uploadsBefore);
  });

  it('keeps a job pending when Clothsy rate-limits the status poll', async () => {
    const { service, install, request, clothsy, advance } = await setup();
    const { jobId } = await service.startTryOn(install, request);
    advance(10_000);
    vi.spyOn(clothsy, 'getTryOn').mockRejectedValueOnce(new ClothsyFailure(429, 'RATE_LIMITED', 'Slow down', 2));
    expect(await service.getTryOn(install, jobId)).toMatchObject({ status: 'pending' });
  });

  it('unlocks live try-ons with an access code and exempts the install from the credit floor', async () => {
    const { service, install, request, signIn } = await setup({ mode: 'live', credits: 6 });
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({ code: 'DEMO_MODE' });

    expect(await service.redeem(install, ' judge-alpha-7q2 ')).toEqual({ liveRemaining: 3 });
    const judge = await signIn();
    expect(judge).toMatchObject({ isJudge: true, liveRemaining: 3 });
    await expect(service.startTryOn(judge, request)).resolves.toMatchObject({ status: 'pending', mode: 'live' });
    // Redeeming the same code again adds nothing.
    expect(await service.redeem(judge, 'JUDGE-ALPHA-7Q2')).toEqual({ liveRemaining: 2 });
  });

  it('rejects unknown codes and codes used on too many installs', async () => {
    const { service, install } = await setup();
    await expect(service.redeem(install, 'NOT-A-REAL-CODE')).rejects.toMatchObject({ status: 400, code: 'INVALID_CODE' });

    const others = await Promise.all([service.createInstall(), service.createInstall()]);
    const signIn = (token: string) =>
      service.authenticate(new Request('http://test/api', { headers: { authorization: `Bearer ${token}` } }));
    await service.redeem(install, 'OWNER-DEMO-K9X4');
    await service.redeem(await signIn(others[0].token), 'OWNER-DEMO-K9X4');
    await expect(service.redeem(await signIn(others[1].token), 'OWNER-DEMO-K9X4')).rejects.toMatchObject({
      status: 409,
      code: 'INVALID_CODE',
    });
  });

  it('parses access codes and refuses malformed ones', () => {
    expect(parseJudgeCodes('')).toEqual(new Map());
    expect(parseJudgeCodes('abc-defgh:3, OWNER-1234567:10')).toEqual(
      new Map([
        ['ABC-DEFGH', 3],
        ['OWNER-1234567', 10],
      ]),
    );
    expect(() => parseJudgeCodes('short:3')).toThrow();
    expect(() => parseJudgeCodes('LONG-ENOUGH-CODE')).toThrow();
  });

  it('deletes an install with its stored photos, results and cache, and nothing of anyone else', async () => {
    const { service, install, request, advance, memory, signIn } = await setup({ mode: 'live', liveQuota: 1 });
    const { jobId } = await service.startTryOn(install, request);
    advance(10_000);
    await service.getTryOn(install, jobId);

    const other = await service.createInstall();
    const otherInstall = await service.authenticate(
      new Request('http://test/api', { headers: { authorization: `Bearer ${other.token}` } }),
    );
    await service.uploadGarment(otherInstall, GARMENT, { garmentKey: 'hm:1', title: 'Blazer' });

    expect([...memory.objects.keys()].some((p) => p.startsWith('results/'))).toBe(true);
    await service.deleteInstall(install);

    await expect(signIn()).rejects.toMatchObject({ status: 401 });
    expect(memory.cache.size).toBe(0);
    const left = [...memory.objects.keys()];
    expect(left).toHaveLength(1);
    expect(left[0]).toMatch(new RegExp(`^garments/${otherInstall.id}/`));
    expect(memory.installs.has(otherInstall.id)).toBe(true);
  });

  it('deletes everything made from the same photo on other installs too (a reinstall reuses the photo)', async () => {
    const { service, install, request, advance } = await setup({ mode: 'live', liveQuota: 2 });
    const first = await service.startTryOn(install, request);
    advance(10_000);
    await service.getTryOn(install, first.jobId);

    // The same shopper reinstalls the extension: a new install, the same photo.
    const reinstall = await service.createInstall();
    const second = await service.authenticate(
      new Request('http://test/api', { headers: { authorization: `Bearer ${reinstall.token}` } }),
    );
    await service.uploadPerson(second, PERSON);
    await service.uploadGarment(second, GARMENT, { garmentKey: GARMENT_KEY, title: 'Jacket' });
    const fromCache = await service.startTryOn(second, request);
    expect(fromCache.cached).toBe(true);

    await service.deleteInstall(second);

    // Nothing made from that photo survives on the first install: no try-on pointing at a deleted file.
    await expect(service.getTryOn(install, first.jobId)).rejects.toMatchObject({ status: 404 });
    await expect(service.startTryOn(install, request)).rejects.toMatchObject({ status: 409, code: 'PERSON_EXPIRED' });
  });

  it('rejects requests without a valid install token', async () => {
    const { service } = await setup();
    const request = new Request('http://test/api', { headers: { authorization: 'Bearer fc_nope' } });
    await expect(service.authenticate(request)).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
  });
});
