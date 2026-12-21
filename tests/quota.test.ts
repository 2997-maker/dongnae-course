import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getCooldown, getQuotaState, noteCooldown, noteGenrankQuota, resetQuota } from '@/lib/genrank/quota';

const headers = (values: Record<string, string>) => new Headers(values);

describe('GenRank quota tracking', () => {
  beforeEach(() => resetQuota());
  afterEach(() => resetQuota());

  it('reads quota headers into state', () => {
    noteGenrankQuota(headers({
      'X-Quota-Limit': '1000', 'X-Quota-Remaining': '984', 'X-Quota-Month-Limit': '10000', 'X-Quota-Month-Remaining': '9985',
    }));
    const state = getQuotaState();
    expect(state).toMatchObject({ limit: 1000, remaining: 984, monthLimit: 10000, monthRemaining: 9985, nearLimit: false, exhausted: false });
    expect(state.updatedAt).not.toBeNull();
  });

  it('flags nearLimit at 10% (or 5) and exhausted at zero', () => {
    noteGenrankQuota(headers({ 'X-Quota-Limit': '100', 'X-Quota-Remaining': '11' }));
    expect(getQuotaState().nearLimit).toBe(false);
    noteGenrankQuota(headers({ 'X-Quota-Limit': '100', 'X-Quota-Remaining': '10' }));
    expect(getQuotaState().nearLimit).toBe(true);
    expect(getQuotaState().exhausted).toBe(false);
    noteGenrankQuota(headers({ 'X-Quota-Limit': '100', 'X-Quota-Remaining': '0' }));
    expect(getQuotaState().exhausted).toBe(true);
  });

  it('ignores malformed headers', () => {
    noteGenrankQuota(headers({ 'X-Quota-Limit': 'abc', 'X-Quota-Remaining': '-3' }));
    expect(getQuotaState().remaining).toBeNull();
  });

  it('records a cooldown that blocks immediate retries until it expires', () => {
    noteCooldown('RATE_LIMITED', 7);
    const cooldown = getCooldown();
    expect(cooldown?.code).toBe('RATE_LIMITED');
    expect(cooldown?.retryAfter).toBeGreaterThan(0);
    expect(cooldown?.retryAfter).toBeLessThanOrEqual(7);
    noteCooldown('QUOTA_EXCEEDED', 30);
    expect(getCooldown()?.code).toBe('QUOTA_EXCEEDED');
    expect(getCooldown()?.retryAfter).toBeGreaterThan(7);
  });
});
