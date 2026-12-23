import { describe, expect, it } from 'vitest';
import {
  absoluteShareUrl,
  emptyKeep,
  isSaved,
  isVisited,
  keepCounts,
  keepStatusLine,
  parseKeep,
  savedStores,
  serializeKeep,
  toggleSaved,
  toggleVisited,
  visitedStores,
  type KeptStore,
} from '@/lib/anboin/keep';

const FOG: KeptStore = { id: '100', name: '쎄비', cat: '테마카페', type: 'fog', kind: 'cafe', week: '2026-51' };
const AI: KeptStore = {
  id: '200',
  name: '어니언 성수',
  cat: '카페',
  type: 'ai',
  kind: 'cafe',
  week: '2026-51',
  models: 4,
  rank: 1,
  entityId: '294ce034-8b14-44e8-a002-3ace4b88fbec',
};

describe('저장(찜)·가봤어요 상태 — keep.ts', () => {
  it('저장 토글: 켜면 savedAt 이 붙고, 끄면 항목이 사라진다', () => {
    let state = emptyKeep();
    state = toggleSaved(state, FOG, '2026-12-24T01:00:00.000Z');
    expect(isSaved(state, '100')).toBe(true);
    expect(isVisited(state, '100')).toBe(false);
    expect(keepCounts(state)).toEqual({ saved: 1, visited: 0 });
    expect(savedStores(state)[0].savedAt).toBe('2026-12-24T01:00:00.000Z');

    state = toggleSaved(state, FOG, '2026-12-24T01:05:00.000Z');
    expect(isSaved(state, '100')).toBe(false);
    expect(state.items['100']).toBeUndefined();
    expect(keepCounts(state)).toEqual({ saved: 0, visited: 0 });
  });

  it('가봤어요와 저장은 서로 지우지 않는다', () => {
    let state = toggleSaved(emptyKeep(), FOG, '2026-12-24T01:00:00.000Z');
    state = toggleVisited(state, FOG, '2026-12-24T02:00:00.000Z');
    expect(keepCounts(state)).toEqual({ saved: 1, visited: 1 });
    expect(isSaved(state, '100')).toBe(true);
    expect(isVisited(state, '100')).toBe(true);
    expect(visitedStores(state).length).toBe(1);

    // 저장만 해제해도 가봤어요는 남는다
    state = toggleSaved(state, FOG, '2026-12-24T03:00:00.000Z');
    expect(isSaved(state, '100')).toBe(false);
    expect(isVisited(state, '100')).toBe(true);
    expect(keepCounts(state)).toEqual({ saved: 0, visited: 1 });

    // 가봤어요까지 해제하면 항목이 정리된다
    state = toggleVisited(state, FOG, '2026-12-24T04:00:00.000Z');
    expect(state.items['100']).toBeUndefined();
    expect(keepCounts(state)).toEqual({ saved: 0, visited: 0 });
  });

  it('직렬화·복원: 깨진 값과 잘못된 항목은 버리고 저장된 것만 살린다', () => {
    let state = toggleSaved(emptyKeep(), AI, '2026-12-24T01:00:00.000Z');
    state = toggleSaved(state, FOG, '2026-12-24T02:00:00.000Z');
    const restored = parseKeep(serializeKeep(state));
    expect(keepCounts(restored)).toEqual({ saved: 2, visited: 0 });
    expect(restored.items['200'].entityId).toBe(AI.entityId);
    expect(savedStores(restored)[0].id).toBe('100'); // 최근 저장 순

    expect(parseKeep(null)).toEqual(emptyKeep());
    expect(parseKeep('{broken')).toEqual(emptyKeep());
    expect(parseKeep('{"items":{"x":{"name":""},"y":null}}')).toEqual(emptyKeep());
    const mixed = parseKeep('{"v":1,"items":{"ok":{"name":"굿","type":"fog"},"bad":{"name":""}}}');
    expect(Object.keys(mixed.items)).toEqual(['ok']);
  });

  it('상태 문구: 안개 너머 가게는 측정 주 기준 저장됨 · 다음 주 AI 진입 비교 예정', () => {
    expect(keepStatusLine(FOG)).toBe('2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정');
    expect(keepStatusLine({ ...FOG, week: '' })).toBe('저장 당시주 기준 저장됨 · 다음 주 AI 진입 비교 예정');
    expect(keepStatusLine(AI)).toBe('2026-51주 기준 AI가 본 가게로 저장됨');
  });

  it('공유 URL: 좌표·레벨·업종·커튼·가게 쿼리를 그대로 붙인다', () => {
    expect(absoluteShareUrl('https://dongnae-course.vercel.app/', '?lat=37.54450&lng=127.05600&z=4&kind=cafe&split=42&place=999001')).toBe(
      'https://dongnae-course.vercel.app/?lat=37.54450&lng=127.05600&z=4&kind=cafe&split=42&place=999001',
    );
    expect(absoluteShareUrl('https://dongnae-course.vercel.app', 'lat=1')).toBe('https://dongnae-course.vercel.app/?lat=1');
  });
});
