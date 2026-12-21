#!/usr/bin/env node
/**
 * 실API 스모크 테스트 (선택): GENRANK_API_KEY · KAKAO_REST_API_KEY 가 있는 환경에서만 실행.
 * 상태·건수·지연·쿼터 잔여만 출력한다. 키, Authorization 헤더, 원문 응답, 카카오 문서 내용은 출력하지 않는다.
 */
const genrankKey = process.env.GENRANK_API_KEY?.trim();
const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();
const genrankBase = (process.env.GENRANK_API_BASE?.trim() || 'https://www.genrank.com/api/v2').replace(/\/+$/, '');

if (!genrankKey || !kakaoKey) {
  console.log('[smoke] GENRANK_API_KEY / KAKAO_REST_API_KEY 가 없어 실API 스모크를 건너뜁니다. (빌드·테스트는 키 없이 통과)');
  process.exit(0);
}

async function timed(label, url, headers, summarize) {
  const started = Date.now();
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    const ms = Date.now() - started;
    const quota = response.headers.get('X-Quota-Remaining');
    if (!response.ok) {
      console.log(`[smoke] ${label}: HTTP ${response.status} (${ms}ms)${quota ? ` · 쿼터 잔여 ${quota}` : ''}`);
      return;
    }
    const body = await response.json();
    console.log(`[smoke] ${label}: HTTP ${response.status} (${ms}ms) ${summarize(body)}${quota ? ` · 쿼터 잔여 ${quota}` : ''}`);
  } catch (error) {
    console.log(`[smoke] ${label}: 실패 (${Date.now() - started}ms) · ${error instanceof Error ? error.name : 'Error'}`);
  }
}

const genrankHeaders = { Authorization: `Bearer ${genrankKey}`, Accept: 'application/json' };
const kakaoHeaders = { Authorization: `KakaoAK ${kakaoKey}`, Accept: 'application/json' };

await timed('GenRank /regions', `${genrankBase}/regions?language=ko`, genrankHeaders,
  (body) => `regions=${body.regions?.length ?? 0}`);
await timed('GenRank /models', `${genrankBase}/models?language=ko&scope=regional`, genrankHeaders,
  (body) => `models=${body.models?.length ?? 0}`);
await timed('GenRank /questions/places-cafes--seoul-gangdong/results',
  `${genrankBase}/questions/places-cafes--seoul-gangdong/results?language=ko`, genrankHeaders,
  (body) => `responses=${body.responses?.length ?? 0} · entities=${body.entities?.length ?? 0} · week=${body.week_start ?? '-'}`);
await timed('GenRank /runs', `${genrankBase}/runs?language=ko&scope=regional`, genrankHeaders,
  (body) => `runs=${body.runs?.length ?? 0} · latest=${body.runs?.[0]?.status ?? '-'}`);
await timed('Kakao 로컬 keyword', 'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EA%B0%95%EB%8F%99%EA%B5%AC%20%EC%B9%B4%ED%8E%98&size=5',
  kakaoHeaders, (body) => `documents=${body.documents?.length ?? 0}`);
