import { readHealth } from '@/lib/health';
import { jsonOk } from '@/lib/api/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Reports configuration state as booleans only — never key values. */
export async function GET(): Promise<Response> {
  return jsonOk(readHealth(), { 'Cache-Control': 'no-store' });
}
