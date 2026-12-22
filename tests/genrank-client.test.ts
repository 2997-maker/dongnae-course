import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { genrankFetch, GenrankError } from '@/lib/genrank/client';
import { clearCache } from '@/lib/genrank/cache';
import { resetQuota } from '@/lib/genrank/quota';
import { parseRegionsResponse } from '@/lib/genrank/schema';
import { REGIONS_RESPONSE } from './fixtures/genrank';
import { jsonResponse } from './fixtures/kakao';

const TEST_KEY = 'test-genrank-key';

function mockFetch(...responses: Response[]) {
  const queue = [...responses];
  const fn = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const next = queue.shift();
    if (!next) throw new Error('unexpected fetch');
    return next;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('genrankFetch', () => {
  beforeEach(() => {
    clearCache();
    resetQuota();
    process.env.GENRANK_API_KEY = TEST_KEY;
  });
  afterEach(() => {
    delete process.env.GENRANK_API_KEY;
    vi.unstubAllGlobals();
  });

  it('calls the v2 API with Bearer auth and language=ko, then serves from cache', async () => {
    const fetchMock = mockFetch(jsonResponse(REGIONS_RESPONSE, {
      headers: { ETag: '"v1"', 'X-Quota-Limit': '1000', 'X-Quota-Remaining': '999' },
    }));
    const first = await genrankFetch('regions', undefined, { parse: parseRegionsResponse });
    expect(first.cached).toBe(false);
    expect(first.data.regions).toHaveLength(REGIONS_RESPONSE.regions.length);
    expect(first.etag).toBe('"v1"');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://www.genrank.com/api/v2/regions?language=ko');
    expect((init?.headers as Headers).get('Authorization')).toBe('Bearer ' + TEST_KEY);
    expect(init?.cache).toBe('no-store');

    const second = await genrankFetch('regions', undefined, { parse: parseRegionsResponse });
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('revalidates expired entries with If-None-Match and accepts 304', async () => {
    const fetchMock = mockFetch(
      jsonResponse(REGIONS_RESPONSE, { headers: { ETag: '"v1"' } }),
      new Response(null, { status: 304, headers: { ETag: '"v1"' } }),
    );
    await genrankFetch('regions', undefined, { parse: parseRegionsResponse, ttlMs: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await genrankFetch('regions', undefined, { parse: parseRegionsResponse, ttlMs: 1 });
    expect(second.cached).toBe(true);
    expect(second.data.regions.length).toBe(REGIONS_RESPONSE.regions.length);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const init = fetchMock.mock.calls[1][1];
    expect((init?.headers as Headers).get('If-None-Match')).toBe('"v1"');
  });

  it('maps 429 to GenrankError with retryAfter, respects the cooldown and never retries immediately', async () => {
    const fetchMock = mockFetch(jsonResponse({ error: 'slow down', code: 'RATE_LIMITED' }, {
      status: 429, headers: { 'Retry-After': '7', 'X-Quota-Remaining': '3' },
    }));
    await expect(genrankFetch('models')).rejects.toMatchObject({ code: 'RATE_LIMITED', status: 429, retryAfter: 7 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(genrankFetch('models')).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(fetchMock).toHaveBeenCalledTimes(1); // blocked by cooldown, no second upstream call
  });

  it('recognises QUOTA_EXCEEDED bodies', async () => {
    mockFetch(jsonResponse({ error: 'quota', code: 'QUOTA_EXCEEDED', retry_at: new Date(Date.now() + 60_000).toISOString() }, { status: 429 }));
    const error = await genrankFetch('models').catch((e) => e);
    expect(error).toBeInstanceOf(GenrankError);
    expect(error.code).toBe('QUOTA_EXCEEDED');
    expect(error.retryAfter).toBeGreaterThan(0);
  });

  it('maps 5xx to UPSTREAM and serves stale cache when available', async () => {
    const fetchMock = mockFetch(
      jsonResponse(REGIONS_RESPONSE, { headers: { ETag: '"v1"' } }),
      jsonResponse({ error: 'boom' }, { status: 503 }),
    );
    await genrankFetch('regions', undefined, { parse: parseRegionsResponse, ttlMs: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const stale = await genrankFetch('regions', undefined, { parse: parseRegionsResponse, ttlMs: 1 });
    expect(stale.stale).toBe(true);
    expect(stale.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    clearCache();
    mockFetch(jsonResponse({ error: 'boom' }, { status: 503 }));
    await expect(genrankFetch('models')).rejects.toMatchObject({ code: 'UPSTREAM', status: 503 });
  });

  it('throws NOT_CONFIGURED without a key and never contacts the network', async () => {
    delete process.env.GENRANK_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(genrankFetch('regions')).rejects.toMatchObject({ code: 'NOT_CONFIGURED', status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never logs or leaks the API key on errors', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockFetch(new Response('upstream failure ' + TEST_KEY, { status: 500 }));
    const error = await genrankFetch('regions').catch((e) => e);
    expect(error).toBeInstanceOf(GenrankError);
    expect(String(error.message)).not.toContain(TEST_KEY);
    expect(JSON.stringify(error)).not.toContain(TEST_KEY);
    expect(log).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('rejects paths outside the allowlist', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(genrankFetch('admin/keys')).rejects.toBeInstanceOf(GenrankError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps malformed JSON to BAD_RESPONSE', async () => {
    mockFetch(new Response('not json', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await expect(genrankFetch('regions', undefined, { parse: parseRegionsResponse })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
});
