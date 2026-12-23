import { readHealth } from '@/lib/health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 설정 상태를 불리언으로만 알려 준다 (비밀값 없음). */
export async function GET(): Promise<Response> {
  return Response.json(readHealth(), { headers: { 'Cache-Control': 'no-store' } });
}
