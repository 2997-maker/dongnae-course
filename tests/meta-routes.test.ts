import { describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { buildViewMetadata } from '@/lib/anboin/meta';
import { readHealth } from '@/lib/health';

describe('메타데이터 · 사이트맵 · 헬스', () => {
  it('동네×업종 메타: 제목에 실측 수치, canonical은 /gunja/cafe', () => {
    const meta = buildViewMetadata('gunja', 'cafe');
    expect(String(meta.title)).toBe('군자 카페 — 143곳 중 100.0% 안 보임');
    expect(meta.alternates?.canonical).toBe('/gunja/cafe');
    expect(JSON.stringify(meta.openGraph?.images)).toContain('/api/og?area=gunja&kind=cafe');
    const seongsu = buildViewMetadata('seongsu', 'cafe');
    expect(String(seongsu.title)).toBe('성수 카페 — 317곳 중 92.7% 안 보임');
  });

  it('사이트맵: 홈 + 4개 동네 + 8개 동네×업종 + 대표 가게 개별 URL(/place/[id])', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(entries.length).toBeGreaterThanOrEqual(13 + 30);
    expect(urls.some((u) => u.endsWith('/seongsu/cafe'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/gunja/cafe'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/hongdae/dining'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/cheonho'))).toBe(true);

    const placeUrls = urls.filter((u) => u.includes('/place/'));
    expect(placeUrls.length).toBeGreaterThanOrEqual(30);
    expect(new Set(placeUrls).size).toBe(placeUrls.length);
    // 대표 AI 가게(어니언 성수)와 안개 너머 가게(스타벅스 성수점)가 실려 있다
    expect(placeUrls.some((u) => u.endsWith('/place/145791269'))).toBe(true);
    expect(placeUrls.some((u) => u.endsWith('/place/771811963'))).toBe(true);
    for (const u of placeUrls) expect(u).toMatch(/\/place\/\d{1,20}$/);
  });

  it('헬스 체크는 비밀값 없이 상태만 알려 준다', () => {
    const health = readHealth();
    expect(health.ok).toBe(true);
    expect(health.service).toBe('안개 너머 가게');
    expect(health.week).toBe('2026-51');
    expect(typeof health.kakaoMap).toBe('boolean');
  });
});
