import { describe, expect, it } from 'vitest';
import { createMockClothsy } from './mock';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const KEY = 'a'.repeat(64);

function setup() {
  let clock = 1_000_000;
  const clothsy = createMockClothsy({ latencyMs: 5_000, now: () => clock });
  return { clothsy, advance: (ms: number) => (clock += ms) };
}

describe('mock Clothsy', () => {
  it('follows the documented upload → pending → success shapes', async () => {
    const { clothsy, advance } = setup();
    const person = await clothsy.uploadImage(JPEG, 'image/jpeg');
    const garment = await clothsy.uploadImage(JPEG, 'image/jpeg');
    expect(person.id).toMatch(/^img_/);
    expect(Date.parse(person.expiresAt)).toBe(1_000_000 + 24 * 60 * 60 * 1000);

    const { id } = await clothsy.createTryOn({ personImageId: person.id, garmentImageId: garment.id, idempotencyKey: KEY });
    expect(await clothsy.getTryOn(id)).toEqual({ id, status: 'pending', resultUrl: null });
    advance(5_000);
    const done = await clothsy.getTryOn(id);
    expect(done).toMatchObject({ id, status: 'success' });

    const result = await clothsy.downloadResult(done.resultUrl!);
    expect(result.contentType).toBe('image/svg+xml');
    expect(new TextDecoder().decode(result.bytes)).toContain('MOCK PREVIEW');
  });

  it('returns the same try-on for a reused idempotency key', async () => {
    const { clothsy } = setup();
    const a = await clothsy.uploadImage(JPEG, 'image/jpeg');
    const b = await clothsy.uploadImage(JPEG, 'image/jpeg');
    const input = { personImageId: a.id, garmentImageId: b.id, idempotencyKey: KEY };
    expect((await clothsy.createTryOn(input)).id).toBe((await clothsy.createTryOn(input)).id);
  });

  it('uses Clothsy error codes for bad keys, expired ids and fixtures', async () => {
    const { clothsy, advance } = setup();
    const a = await clothsy.uploadImage(JPEG, 'image/jpeg');
    const b = await clothsy.uploadImage(JPEG, 'image/jpeg');
    const base = { personImageId: a.id, garmentImageId: b.id };

    await expect(clothsy.createTryOn({ ...base, idempotencyKey: 'short' })).rejects.toMatchObject({
      status: 400,
      code: 'MISSING_IDEMPOTENCY_KEY',
    });
    await expect(
      clothsy.createTryOn({ ...base, idempotencyKey: KEY, title: 'x [mock:garment-rejected]' }),
    ).rejects.toMatchObject({ status: 422, code: 'GARMENT_REJECTED' });
    await expect(
      clothsy.createTryOn({ ...base, idempotencyKey: 'b'.repeat(64), title: 'x [mock:no-credits]' }),
    ).rejects.toMatchObject({ status: 402, code: 'INSUFFICIENT_CREDITS' });

    advance(24 * 60 * 60 * 1000);
    await expect(clothsy.createTryOn({ ...base, idempotencyKey: 'c'.repeat(64) })).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_IMAGE_ID',
    });
  });
});
