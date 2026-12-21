import type { ApiError } from '@/lib/types';

/** Consistent error envelope: { error: { code, message, retryAfter? } }. Never includes secrets or upstream bodies. */
export function jsonError(status: number, code: string, message: string, extraHeaders: Record<string, string> = {}, retryAfter?: number): Response {
  const body: ApiError = { error: { code, message, ...(retryAfter !== undefined ? { retryAfter } : {}) } };
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders });
  if (retryAfter !== undefined) headers.set('Retry-After', String(Math.max(1, Math.ceil(retryAfter))));
  return new Response(JSON.stringify(body), { status, headers });
}

export function jsonOk(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}
