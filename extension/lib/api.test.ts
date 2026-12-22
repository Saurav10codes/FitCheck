import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { resetUnknownInstall } from './reset';

vi.mock('./reset', () => ({ resetUnknownInstall: vi.fn(async () => {}) }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('api request', () => {
  it('retries a failed connection and succeeds (first request after a restart)', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(json({ installId: 'i', mode: 'mock', liveRemaining: 0 }));
    vi.stubGlobal('fetch', fetch);
    const me = api.me('fc_token');
    await vi.runAllTimersAsync();
    await expect(me).resolves.toMatchObject({ mode: 'mock' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up after three attempts with the reason Chrome gave', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const me = api.me('fc_token').catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    const error = await me;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'NETWORK' });
    expect((error as ApiError).message).toContain('Failed to fetch');
  });

  it('does not retry API errors, and names a server that is not the FitCheck API', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ error: 'No', code: 'QUOTA_EXCEEDED' }, 403));
    vi.stubGlobal('fetch', fetch);
    await expect(api.me('fc_token')).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>404</html>', { status: 404 })));
    await expect(api.me('fc_token')).rejects.toMatchObject({ code: 'NETWORK', message: expect.stringContaining("isn't the FitCheck API") });
  });

  it('resets this device when the server no longer knows its install, and only then', async () => {
    const unknown = () => json({ error: 'Missing or unknown install token.', code: 'UNAUTHORIZED' }, 401);
    vi.stubGlobal('fetch', vi.fn(async () => unknown()));
    await expect(api.me('fc_gone')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(resetUnknownInstall).toHaveBeenCalledWith('fc_gone');

    vi.mocked(resetUnknownInstall).mockClear();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Slow down.', code: 'RATE_LIMITED' }, 429)));
    await expect(api.me('fc_token')).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    vi.stubGlobal('fetch', vi.fn(async () => unknown()));
    await expect(api.install()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(resetUnknownInstall).not.toHaveBeenCalled();
  });
});
