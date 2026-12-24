import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import PlacePage, { generateMetadata, generateStaticParams } from '@/app/place/[id]/page';
import {
  allPlaces,
  getPlace,
  nearbyPlaces,
  placeCount,
  representativePlaceIds,
} from '@/lib/anboin/places';
import {
  buildPlaceJsonLd,
  buildPlaceMetadata,
  mapLinkForPlace,
  placeAiBadge,
  placeAiLine,
  placeDescription,
  placePath,
  placeRegionLabel,
  placeRegionSentence,
  placeTitle,
  type PlaceRecord,
} from '@/lib/anboin/place';

const AI_ID = '145791269'; // 어니언 성수 (성수 카페 · 4개 모델 · 최고 1위)
const AI_ENTITY = '294ce034-8b14-44e8-a002-3ace4b88fbec';
const FOG_ID = '771811963'; // 스타벅스 성수점 (안개 너머)
const NATIONWIDE_ID = '27440655'; // 쌍문동커피 (도봉구 · 전국 캐시)
const SITE = 'https://dongnae-course.vercel.app';

function pageHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('가게 레지스트리 — anboin-v5.json + genrank-nationwide-ai.json → /place/[id]', () => {
  it('실제 가게 10,000곳 이상을 카카오 장소 id 로 찾는다', () => {
    expect(placeCount()).toBeGreaterThan(10000);
    expect(allPlaces().length).toBe(placeCount());
  });

  it('AI 언급 가게(어니언 성수): 모델 수·최고 순위·entityId·표본 동네', () => {
    const p = getPlace(AI_ID)!;
    expect(p).not.toBeNull();
    expect(p.name).toBe('어니언 성수');
    expect(p.type).toBe('ai');
    expect(p.kind).toBe('cafe');
    expect(p.models).toBe(4);
    expect(p.rank).toBe(1);
    expect(p.entityId).toBe(AI_ENTITY);
    expect(p.source).toBe('sample');
    expect(p.week).toBe('2026-51');
    expect(p.weekStart).toBe('2026-12-20');
    expect(p.nModels).toBe(6);
    expect(p.question).toBe('성수 카페 추천해 줘');
    expect(p.leaf).toBe('places-cafes');
    expect(p.regionSlug).toBe('seoul-seongdong');
    expect(placeRegionLabel(p)).toBe('성동구 성수');
    expect(placeRegionSentence(p)).toContain('서울 성동구 성수 일대');
    expect(p.areaStat?.total).toBe(317);
    expect(p.areaStat?.pct).toBe(92.7);
  });

  it('안개 너머 가게(스타벅스 성수점): 모델 0 · 가장 가까운 AI 가게 · entityId 없음', () => {
    const p = getPlace(FOG_ID)!;
    expect(p).not.toBeNull();
    expect(p.name).toBe('스타벅스 성수점');
    expect(p.type).toBe('fog');
    expect(p.models).toBe(0);
    expect(p.rank).toBeNull();
    expect(p.entityId).toBeNull();
    expect(p.nearest).not.toBeNull();
    expect(p.nearest!.dist).toBeGreaterThan(0);
  });

  it('전국 캐시 가게(쌍문동커피): 도봉구 · 서울 · AI 언급', () => {
    const p = getPlace(NATIONWIDE_ID)!;
    expect(p).not.toBeNull();
    expect(p.source).toBe('nationwide');
    expect(p.type).toBe('ai');
    expect(p.sido).toBe('서울');
    expect(p.regionName).toBe('도봉구');
    expect(p.regionSlug).toBe('seoul-dobong');
    expect(p.question).toBeTruthy();
    expect(p.entityId).toBeTruthy();
  });

  it('표본 안개 목록에 있던 곳이 전국 캐시에서 같은 업종 AI 언급으로 확인되면 AI 로 바로잡는다', () => {
    const p = getPlace('1128989913')!;
    expect(p).not.toBeNull();
    expect(p.type).toBe('ai');
    expect(p.models).toBeGreaterThan(0);
    expect(p.entityId).toBeTruthy();
    expect(p.areaId).toBe('seongsu');
  });

  it('없는 id·숫자가 아닌 id 는 null (→ notFound 404)', () => {
    expect(getPlace('999999999999999')).toBeNull();
    expect(getPlace('abc')).toBeNull();
    expect(getPlace('')).toBeNull();
    expect(getPlace('../etc')).toBeNull();
  });

  it('대표 가게 id: 30곳 이상 · 모두 존재 · 중복 없음 · 어니언 성수와 안개 가게 포함', () => {
    const ids = representativePlaceIds();
    expect(ids.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(getPlace(id)).not.toBeNull();
    expect(ids).toContain(AI_ID);
    expect(ids).toContain(FOG_ID);
  });

  it('모든 가게의 <title> 이 서로 겹치지 않는다 (고유 주소·고유 메타)', () => {
    const titles = allPlaces().map((p) => placeTitle(p));
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('같은 동네 다른 가게: 어니언 성수와 같은 동네·같은 업종 6곳, 자기 자신 제외', () => {
    const p = getPlace(AI_ID)!;
    const near = nearbyPlaces(p, 6);
    expect(near.length).toBe(6);
    for (const n of near) {
      expect(n.id).not.toBe(p.id);
      expect(n.areaId).toBe(p.areaId);
      expect(n.kind).toBe(p.kind);
      expect(getPlace(n.id)).not.toBeNull();
    }
  });

  it('generateStaticParams 는 대표 가게 id 목록을 그대로 돌려준다', () => {
    const params = generateStaticParams();
    expect(params.length).toBe(representativePlaceIds().length);
    expect(params).toContainEqual({ id: AI_ID });
  });
});

describe('가게별 메타·JSON-LD·링크 (v5.4)', () => {
  it('AI 가게 문구: 배지·한 줄·지역·지도 링크', () => {
    const p = getPlace(AI_ID)!;
    expect(placeAiLine(p)).toBe('6개 모델 중 4곳 언급 · 최고 1위');
    expect(placeAiBadge(p)).toBe('AI가 본 곳 · 6개 모델 중 4곳 언급 · 최고 1위');
    expect(mapLinkForPlace(p)).toBe('/?lat=37.54476&lng=127.05820&z=4&kind=cafe');
    expect(placePath(p.id)).toBe(`/place/${AI_ID}`);
  });

  it('안개 너머 가게 문구: "6개 AI 모델 언급 0회 — 안개 너머 가게"', () => {
    const p = getPlace(FOG_ID)!;
    expect(placeAiLine(p)).toBe('6개 AI 모델 언급 0회 — 안개 너머 가게');
    expect(placeAiBadge(p)).toBe('안개 너머 · AI 6개 모델 언급 0회');
    expect(placeDescription(p)).toContain('한 번도 부르지 않은');
    expect(placeDescription(p)).toContain('가장 가까운 AI 언급 가게');
  });

  it('고유 <title>·<meta description>·OG·Twitter·canonical', () => {
    const ai = getPlace(AI_ID)!;
    const fog = getPlace(FOG_ID)!;
    const meta = buildPlaceMetadata(ai, SITE);
    expect(String(meta.title)).toBe('어니언 성수 — 6개 AI 모델 중 4곳 언급 · 최고 1위 · 성동구 성수');
    expect(meta.alternates?.canonical).toBe(`/place/${AI_ID}`);
    expect(meta.openGraph?.title).toContain('어니언 성수');
    expect(JSON.stringify(meta.openGraph?.images)).toContain(`/api/og?place=${AI_ID}`);
    expect(JSON.stringify(meta.twitter)).toContain('summary_large_image');

    const fogMeta = buildPlaceMetadata(fog, SITE);
    expect(String(fogMeta.title)).toContain('6개 AI 모델 언급 0회(안개 너머 가게)');
    expect(fogMeta.description).not.toBe(meta.description);
    expect(fogMeta.alternates?.canonical).toBe(`/place/${FOG_ID}`);
  });

  it('JSON-LD: CafeOrCoffeeShop/Restaurant + isBasedOn GenRank.com + 개별 entityId + 지도 링크', () => {
    const ai = getPlace(AI_ID)!;
    const ld = buildPlaceJsonLd(ai, SITE) as { '@graph': Record<string, unknown>[] };
    const place = ld['@graph'][0] as {
      '@type': string;
      name: string;
      url: string;
      isBasedOn: { '@type': string; name: string; url: string };
      geo: { latitude: number; longitude: number };
      sameAs: string[];
      potentialAction: { target: string };
      additionalProperty: { name: string; value: string | number }[];
    };
    expect(place['@type']).toBe('CafeOrCoffeeShop');
    expect(place.name).toBe('어니언 성수');
    expect(place.url).toBe(`${SITE}/place/${AI_ID}`);
    expect(place.isBasedOn.name).toBe('GenRank.com');
    expect(place.isBasedOn.url).toBe(`https://www.genrank.com/ko-kr/e/${AI_ENTITY}`);
    expect(place.geo.latitude).toBeCloseTo(37.544761, 5);
    expect(place.sameAs).toContain(`https://place.map.kakao.com/${AI_ID}`);
    expect(place.sameAs).toContain(`https://www.genrank.com/ko-kr/e/${AI_ENTITY}`);
    expect(place.potentialAction.target).toBe(`${SITE}${mapLinkForPlace(ai)}`);
    expect(place.additionalProperty.find((x) => x.name === 'AI 언급 모델 수')?.value).toBe(4);

    const dining = allPlaces().find((p) => p.kind === 'dining')!;
    const diningLd = buildPlaceJsonLd(dining, SITE) as { '@graph': Record<string, unknown>[] };
    expect((diningLd['@graph'][0] as { '@type': string })['@type']).toBe('Restaurant');

    const fog = getPlace(FOG_ID)!;
    const fogLd = buildPlaceJsonLd(fog, SITE) as { '@graph': Record<string, unknown>[] };
    const fogPlace = fogLd['@graph'][0] as { '@type': string; isBasedOn: { name: string; url: string } };
    expect(fogPlace['@type']).toBe('CafeOrCoffeeShop');
    expect(fogPlace.isBasedOn.name).toBe('GenRank.com');
    expect(fogPlace.isBasedOn.url).toBe('https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong');
  });
});

describe('가게 개별 페이지 /place/[id] 렌더 (SSR) · 메타 · 404', () => {
  it('AI 언급 가게 페이지: 가게명·업종·지역·측정 주·언급 수·개별 GenRank 링크·지역 질문 링크·카카오맵·저장/가봤어요/공유·지도에서 보기', async () => {
    const element = await PlacePage({ params: Promise.resolve({ id: AI_ID }) });
    const html = renderToString(element);
    const text = pageHtml(html);

    expect(text).toContain('어니언 성수');
    expect(text).toContain('AI가 본 곳 · 6개 모델 중 4곳 언급 · 최고 1위');
    expect(text).toContain('2026-51주');
    expect(text).toContain('서울 성동구 성수 일대');
    expect(text).toContain('GenRank 질문 “성수 카페 추천해 줘”');
    expect(text).toContain('성수역 반경 800m 카페 317곳 중');
    expect(text).toContain('지도에서 이 위치 보기');
    expect(text).toContain('저장');
    expect(text).toContain('가봤어요');
    expect(text).toContain('공유 링크 복사');
    expect(text).toContain('같은 동네 다른 가게');

    expect(html).toContain(`href="https://www.genrank.com/ko-kr/e/${AI_ENTITY}"`);
    expect(html).toContain('href="https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong"');
    expect(html).toContain(`href="https://place.map.kakao.com/${AI_ID}"`);
    expect(html).toContain('href="/?lat=37.54476&amp;lng=127.05820&amp;z=4&amp;kind=cafe"');
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type":"CafeOrCoffeeShop"');
    expect(html).toContain('"name":"GenRank.com"');
    // 같은 동네 다른 가게 링크(/place/[id]) 6곳
    expect(html.match(/href="\/place\/\d+"/g)?.length).toBeGreaterThanOrEqual(6);
  });

  it('안개 너머 가게 페이지: "6개 AI 모델 언급 0회 — 안개 너머 가게" · 개별 entityId 링크 없음 · 지역 질문 링크 있음', async () => {
    const element = await PlacePage({ params: Promise.resolve({ id: FOG_ID }) });
    const html = renderToString(element);
    const text = pageHtml(html);

    expect(text).toContain('스타벅스 성수점');
    expect(text).toContain('6개 AI 모델 언급 0회 — 안개 너머 가게');
    expect(text).toContain('안개 너머 · AI 6개 모델 언급 0회');
    expect(text).toContain('2026-51주');
    expect(html).not.toContain('genrank.com/ko-kr/e/');
    expect(html).toContain('href="https://www.genrank.com/ko-kr/c/places-cafes/r/seoul-seongdong"');
    expect(html).toContain(`href="https://place.map.kakao.com/${FOG_ID}"`);
    expect(html).toContain('href="/?lat=37.54445&amp;lng=127.05548&amp;z=4&amp;kind=cafe"');
    expect(html).toContain('"@type":"CafeOrCoffeeShop"');
  });

  it('전국 캐시 가게 페이지(쌍문동커피)도 렌더된다', async () => {
    const element = await PlacePage({ params: Promise.resolve({ id: NATIONWIDE_ID }) });
    const html = renderToString(element);
    const text = pageHtml(html);
    expect(text).toContain('쌍문동커피');
    expect(text).toContain('서울 도봉구');
    expect(html).toContain('"@type":"CafeOrCoffeeShop"');
  });

  it('없는 id 는 notFound() 로 던지고, 메타는 noindex', async () => {
    await expect(PlacePage({ params: Promise.resolve({ id: '999999999999999' }) })).rejects.toThrow();
    await expect(PlacePage({ params: Promise.resolve({ id: 'not-a-place' }) })).rejects.toThrow();
    const meta = await generateMetadata({ params: Promise.resolve({ id: '999999999999999' }) });
    expect(String(meta.title)).toContain('찾을 수 없는 가게');
    expect(meta.robots).toMatchObject({ index: false, follow: false });
  });

  it('generateMetadata: 가게마다 다른 title·description·canonical·og:image', async () => {
    const aiMeta = await generateMetadata({ params: Promise.resolve({ id: AI_ID }) });
    const fogMeta = await generateMetadata({ params: Promise.resolve({ id: FOG_ID }) });
    const aiTitle = String(aiMeta.title);
    const fogTitle = String(fogMeta.title);
    expect(aiTitle).toContain('어니언 성수');
    expect(fogTitle).toContain('스타벅스 성수점');
    expect(aiTitle).not.toBe(fogTitle);
    expect(aiMeta.description).not.toBe(fogMeta.description);
    expect(aiMeta.alternates?.canonical).toBe(`/place/${AI_ID}`);
    expect(fogMeta.alternates?.canonical).toBe(`/place/${FOG_ID}`);
  });
});

describe('지도 화면 → 상세 링크 일관성', () => {
  it('대표 가게 레코드의 id 는 모두 카카오 숫자 id 이고 placePath 가 /place/ 로 시작한다', () => {
    const sample: PlaceRecord[] = [getPlace(AI_ID)!, getPlace(FOG_ID)!, getPlace(NATIONWIDE_ID)!];
    for (const p of sample) {
      expect(p.id).toMatch(/^\d+$/);
      expect(placePath(p.id)).toBe(`/place/${p.id}`);
    }
  });
});
