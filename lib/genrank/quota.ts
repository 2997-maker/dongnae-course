import 'server-only';
import type { QuotaState } from '@/lib/types';

const empty: QuotaState = {
  limit: null, remaining: null, monthLimit: null, monthRemaining: null,
  nearLimit: false, exhausted: false, updatedAt: null,
};
let quota = { ...empty };
let rateReset = 0;
let dayReset = 0;
let monthReset = 0;
let cooldown: { code: 'RATE_LIMITED' | 'QUOTA_EXCEEDED'; until: number } | undefined;

function read(headers: Headers, name: string): number | undefined {
  const raw = headers.get(name);
  if (raw === null || !/^\d+$/.test(raw)) return;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

export function noteGenrankQuota(headers: Headers): void {
  const limit = read(headers, 'X-Quota-Limit');
  const remaining = read(headers, 'X-Quota-Remaining');
  const monthLimit = read(headers, 'X-Quota-Month-Limit');
  const monthRemaining = read(headers, 'X-Quota-Month-Remaining');
  if ([limit, remaining, monthLimit, monthRemaining].some((value) => value !== undefined)) {
    quota = {
      ...quota,
      limit: limit ?? quota.limit,
      remaining: remaining ?? quota.remaining,
      monthLimit: monthLimit ?? quota.monthLimit,
      monthRemaining: monthRemaining ?? quota.monthRemaining,
      updatedAt: new Date().toISOString(),
    };
  }
  const now = new Date();
  // With no quota-reset header, allow a fresh probe at the next UTC period boundary.
  if (remaining === 0) dayReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  if (monthRemaining === 0) monthReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  if (read(headers, 'X-RateLimit-Remaining') === 0) {
    const reset = read(headers, 'X-RateLimit-Reset');
    if (reset !== undefined) rateReset = Math.max(rateReset, reset * 1000);
  }
}

export function noteCooldown(code: 'RATE_LIMITED' | 'QUOTA_EXCEEDED', seconds: number): void {
  const until = Date.now() + seconds * 1000;
  if (!cooldown || until > cooldown.until) cooldown = { code, until };
}

export function getCooldown() {
  const now = Date.now();
  if (cooldown && cooldown.until > now) {
    return { code: cooldown.code, retryAfter: Math.ceil((cooldown.until - now) / 1000) };
  }

  cooldown = undefined;
  if (rateReset > now) return { code: 'RATE_LIMITED' as const, retryAfter: Math.ceil((rateReset - now) / 1000) };
}

export function getQuotaState(): QuotaState {
  const near = (remaining: number | null, limit: number | null) =>
    remaining !== null && remaining <= Math.max(5, (limit ?? 0) * 0.1);
  const now = Date.now();
  const remaining = quota.remaining === 0 && now >= dayReset ? null : quota.remaining;
  const monthRemaining = quota.monthRemaining === 0 && now >= monthReset ? null : quota.monthRemaining;
  return {
    ...quota, remaining, monthRemaining,
    nearLimit: near(remaining, quota.limit) || near(monthRemaining, quota.monthLimit),
    exhausted: remaining === 0 || monthRemaining === 0,
  };
}

export function resetQuota(): void {
  quota = { ...empty };
  rateReset = 0;
  dayReset = 0;
  monthReset = 0;
  cooldown = undefined;
}
