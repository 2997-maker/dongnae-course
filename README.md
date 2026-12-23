# 안개 너머 가게

> **안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요**

성수역·천호역·군자역·홍대입구역 반경 800m의 카페·음식점 전수를 GenRank.com 2026-51주 6개 AI 모델의 답변과 대조해, **AI가 이름을 부른 가게는 왼쪽(「AI가 본 곳」), 부르지 않은 가게는 안개 뒤(「안개 너머」)**로 보여 주는 지도입니다. 화면 가운데 커튼을 왼쪽으로 밀면 안개가 걷히며 실제 동네 가게 핀들이 드러납니다.

**v5.1 (2026-12-23): 지도를 자유롭게 밀고 확대하면 그 화면의 카카오 장소를 실시간으로 불러와 전국 70개 지역(67개 시군구 + 제주·세종·울산) GenRank 캐시와 대조합니다.** 상단의 `성수 · 천호 · 군자 · 홍대` 칩은 전수 정밀 데이터 바로가기로 그대로 두었고, 지도를 손가락으로 밀거나 줌하면 자연스럽게 자유 이동 화면으로 바뀝니다. `내 위치` 버튼으로 지금 계신 곳의 안개 너머 가게를 바로 볼 수 있습니다.

배포: **https://dongnae-course.vercel.app** (GenRank.com 개발·영상 공모전 2027, 참가 번호 0251)

---

## 핵심 실측 숫자 (2026-51주 · 반경 800m · 보수적 이름 매칭)

| 동네 (앵커) | GenRank 질문 | 업종 | 카카오 총곳 N | AI가 본 곳 K | 안 보임 | 4주 누적 K / 비율 |
|---|---|---|---:|---:|---:|---:|
| **성동구 성수** (성수역) | “성수 카페 추천해 줘” | 카페 | 317 | 23 | **92.7%** | 45 / 85.8% |
| | “성수 맛집 추천해 줘” | 음식점 | 902 | 26 | **97.1%** | 45 / 95.0% |
| **강동구 천호** (천호역) | “강동 카페 추천해 줘” | 카페 | 169 | 2 | **98.8%** | 9 / 94.7% |
| | “강동 맛집 추천해 줘” | 음식점 | 781 | 18 | **97.7%** | 35 / 95.5% |
| **광진구 군자** (군자역) | “건대 카페 추천해 줘” | 카페 | 143 | **0** | **100%** | 0 / 100% |
| | “건대 맛집 추천해 줘” | 음식점 | 749 | **0** | **100%** | 0 / 100% |
| **마포구 홍대** (홍대입구역) | “마포 카페 추천해 줘” | 카페 | 756 | 6 | **99.2%** | 18 / 97.6% |
| | “마포 맛집 추천해 줘” | 음식점 | 1,879 | 6 | **99.7%** | 13 / 99.3% |

- 합계: **5,696곳 중 81곳(1.4%)만 AI가 언급** (2026-51주 기준). 4개 동네 카페·음식점 8개 질문.
- 군자 발견: GenRank의 광진구 질문이 “건대”로 고정되어 있어 군자역 800m 안에는 AI가 부른 곳이 **0곳**이고, 가장 가까운 AI 언급 가게는 **1.45km 밖**(카페 · 레스또 커피)입니다.
- 데이터 출처: **GenRank.com API v2** (methodology 7.2, `week_start 2026-12-20` = 2026-51주, 6개 모델 · 3,611문항) + **카카오 로컬** 카테고리 검색(CE7/FD6, 2026-12-23 조회).

## 전국 자유 이동 캐시 (v5.1 · GenRank 2026-51주)

| 항목 | 값 |
|---|---:|
| GenRank 지역 질문 | **70개 지역** (67개 시군구 + 시군구가 없는 제주·세종·울산) × 카페·음식점 = **140개 질문** |
| 6개 모델이 이름을 부른 가게 (지역×업종 엔티티 합집합) | **5,796건** (카페 2,465 · 음식점 3,331) |
| 카카오 좌표를 확인한 가게 (정적 캐시 `lib/data/genrank-nationwide-ai.json`, 644KB) | **4,665곳** (카페 1,923 · 음식점 2,742 · 80.5%) — 경계 상권 54곳 포함 |
| 예) 강남역 화면(390×844 · 레벨 4) 카페 | 카카오 total 266곳 중 AI 언급 **13곳** → **95.1% 안 보임** (지도 핀 50곳) |
| 예) 부산 서면역 화면 카페 | 카카오 total 275곳 중 AI 언급 **10곳** → **96.4% 안 보임** (지도 핀 48곳) |
| 예) 제주 애월 화면 카페 | 카카오 total 5곳 중 AI 언급 **1곳**(인디고인디드) → **80.0% 안 보임** |

- v5.1 은 `장소 id`로 카카오 실시간 문서와 전국 캐시를 매칭하고, 화면 안 AI 언급 수는 **좌표가 확인된 전국 캐시** 기준으로 셉니다. 좌표를 못 찾은 나머지 1,131건은 화면 안 AI 수에 들어가지 않으므로 자유 이동 화면의 “안 보임” 비율은 약간 낮게 나옵니다(보수적).
- 카카오 로컬 카테고리 검색은 질의당 최대 45곳만 돌려주므로, 지도에 그린 핀 수(`지도 핀 N곳`)와 공식 `total_count`(`전체 N곳`)를 항상 함께 표시합니다. 자유 이동 화면에서는 카카오 문서의 장소 id로 AI 언급을 판정합니다.

---

## 화면과 기능 (2026-12-23 v5.1)

- **수직 안개 커튼 슬라이더** — 지도 위 커튼(기본 42%)을 포인터로 드래그하거나 `←/→`(Shift 10%p), Home/End로 움직입니다. 왼쪽은 AI가 본 가게(먹색 핀), 오른쪽은 안개에 덮인 안개 너머 가게(주홍 핀)가 드러나며, 커튼을 왼쪽으로 밀수록 안개가 걷힙니다. `prefers-reduced-motion`에서는 힌트 모션과 안개 드리프트를 끕니다.
- **지도 자유 이동 (팬·줌)** — 지도를 드래그하거나 확대·축소해 멈추면(`idle`, 450ms 디바운스) 현재 뷰포트 bbox로 `/api/places`를 호출합니다. 서버는 카카오 로컬 category 검색(CE7/FD6, 최대 3페이지 45곳 + 공식 `meta.total_count`)을 부르고, 화면 안 AI 언급 가게는 전국 GenRank 캐시 좌표에서 찾아 핀으로 그립니다. 상단 숫자 배너는 `현재 화면 카페 394곳 중 96.4% 안 보임`처럼 실시간 갱신되고 `지도 핀 50곳 · 전체 394곳`을 정직하게 병기합니다. 화면 안 AI 언급이 0곳이면 “이 구역엔 AI가 부른 곳이 0곳입니다”와 가장 가까운 AI 언급 가게·거리를 보여 줍니다.
- **너무 넓게 줌아웃하면** 화면 폭 3km 초과 시 카카오를 호출하지 않고 “지도를 조금 더 확대해 안개 너머 가게를 확인하세요” 안내만 띄웁니다(과호출 방어).
- **내 위치** — 지도 우측 하단 `내 위치` 버튼. `navigator.geolocation.getCurrentPosition`으로 지도를 옮기고 그 자리의 안개 너머 가게를 즉시 불러옵니다. 권한을 거부하면 부드러운 토스트로 안내합니다.
- **공유 URL** — 고정 동네 `/seongsu/cafe?split=62&place=…`, 자유 이동 `/?lat=37.4979&lng=127.0276&z=4&kind=cafe&split=42&place=…`. 링크를 열면 그 동네·그 커튼 위치 그대로 열립니다.
- **동네×업종** — 성수 · 천호 · 군자 · 홍대는 전수 정밀 데이터 바로가기(원탭). 자유 이동 중에는 업종 토글이 그 자리에서 실시간 재조회합니다.
- **핀 탭 → 하단 시트** — 안개 너머 가게는 `AI 6개 모델 언급 0회 · 2026-51주` 배지, 화면 중심까지 거리, 가장 가까운 AI 언급 가게와 거리, 카카오맵 링크를. AI가 본 가게는 `6개 모델 중 N곳 언급 · 최고 순위`, GenRank 원문 링크를 보여 줍니다.
- **측정 방법과 한계** — 모달에서 8개 실측 표, 질문 문장, 매칭 규칙, 자유 이동 캐시 구조, 한계를 확인합니다. 모든 화면에 `출처: GenRank.com` 표기.
- 디자인: 종이(`#F1EEE7`) · 먹(`#161616`) · 주홍(`#DE3F1A`), 한글 자간 0, 굵기 400/500/700, 4px 그리드, 모바일 `390×844` 풀블리드 지도(화면의 약 70%+가 지도+커튼). **v5.1 시각 보정**: 출처 칩을 우측 하단으로 옮겨 커튼 선·카카오 축척바(`250m kakao`)와 겹치지 않게 정리했습니다(내 위치 버튼은 그 위).

## 로컬 실행

```bash
npm ci
npm run dev          # http://localhost:3000
# 카카오 지도 대신 간이 벡터 지도로도 동작합니다 (키 없이 빌드·테스트 통과)
# 실제 카카오 지도를 로컬에서 보려면:
# NEXT_PUBLIC_KAKAO_MAP_KEY=<카카오 JavaScript 키> npm run dev
```

검증 명령:

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## 데이터 갱신 (다음 주 2026-52주에 다시 만들기)

고정 4개 동네는 `lib/data/anboin-v5.json`(480KB)으로, 전국 자유 이동 캐시는 `lib/data/genrank-nationwide-ai.json`(644KB)으로 동작합니다. 자유 이동만 `/api/places`에서 카카오 로컬 category 검색을 실시간(10분 메모리 캐시 + CDN `s-maxage=3600`)으로 부릅니다.

```bash
# 1) 전국 GenRank 2026-51주 질문 140개(70개 지역 × 카페·음식점) 1회 수집
#    (같은 주 기존 프로브 응답 8건은 재사용, API 한도 X-Quota-Remaining 확인)
python3 scripts/collect-genrank-nationwide.py          # → scripts/.cache/nationwide/q-*.json

# 2) AI 언급 가게 → 카카오 키워드 검색 좌표 매칭(이어 받기, --max-calls/--max-seconds)
KAKAO_REST_API_KEY=... python3 scripts/collect-nationwide-coords.py

# 3) 전국 정적 JSON 빌드
python3 scripts/build-nationwide-ai.py                 # → lib/data/genrank-nationwide-ai.json
```

- `scripts/collect-genrank-nationwide.py` — 지역 목록은 `scripts/source/genrank-2026-51/nationwide-regions.json`(70개). 분당 레이트 리밋을 헤더로 보고 페이스 조절합니다.
- `scripts/collect-nationwide-coords.py` — 엔티티 이름 변형(괄호 제거 → 원래 → 괄호 안 → 특징 토큰)으로 카카오 키워드 검색. 주소가 해당 시군구이면서 이름이 보수적으로 맞는 후보만 채택합니다.
- `scripts/build-nationwide-ai.py` — strict 매칭 + 경계 상권 보충, 장소 id 중복 제거 후 정적 JSON 생성.

고정 4개 동네 갱신은 기존과 같습니다:

```bash
# 1) GenRank 주간 답변에서 "이번 주 이름이 오른 가게" 원자료 추출 → scripts/source/genrank-<주>/
#    (GenRank API v2 /questions/{leaf}--{region}/results, 8개 질문 = 8콜)
#    결과 형식: a-<area>-<kind>.json  (entities[].surfaces = 6개 모델 중 언급한 모델 수, hit = 카카오 매칭)

# 2) 카카오 로컬 반경 800m 핀 수집 (격자 분할, 셀 total_count > 45곳이면 4등분)
KAKAO_REST_API_KEY=... npm run data:pins      # → scripts/.cache/pins/v5-raw-*.json

# 3) 정적 JSON 빌드 (이름 매칭은 scripts/source의 GenRank 원자료에 이미 담김)
npm run data:build                             # → lib/data/anboin-v5.json
```

- `scripts/collect-kakao-pins.py` — 카카오 로컬 카테고리 검색(CE7/FD6) 격자 분할 수집기. 쿼리당 최대 45곳 제한을 사분면 분할로 우회하며, 키는 셸 환경변수로만 받습니다.
- `scripts/build-anboin-data.py` — GenRank 원자료(`scripts/source/genrank-2026-51/`)와 핀 원자료를 합쳐 `N / K / 안 보임 / 가장 가까운 AI 가게`를 계산합니다.
- `scripts/source/genrank-2026-51/` — 2026-51주 실측 원자료 8개 질문 + 4주 누적 표(`four-week-table.json`).

## 아키텍처

```
app/
  page.tsx                 / → 성수·카페 (+ 자유 이동 URL ?lat=&lng=&z=&kind=&split=)
  [area]/page.tsx          /seongsu (기본 카페, ?kind=dining)
  [area]/[kind]/page.tsx   /seongsu/cafe, /gunja/dining … (generateStaticParams 8개)
  api/places/route.ts      자유 이동 실시간 조회 (카카오 category 3페이지 + 전국 캐시 매칭)
  api/og/route.tsx         1200×630 공유 카드 (동네별 ?area=&kind=)
  api/health/route.ts      설정 상태 불리언
  sitemap.ts, robots.ts    / + 4개 동네 + 8개 동네×업종
components/
  AnboinApp.tsx            패널 · 커튼 핸들(role=slider) · 안개 · 하단 시트 · 자유 이동 · 내 위치 · URL 동기화
  MapStage.tsx             카카오맵 SVG 오버레이(투영 동기화) · idle 감지(450ms) · flyTo / 키 없으면 간이 지도
  MethodSheet.tsx          측정 방법과 한계
  AnboinScreen.tsx         서버 진입점 (JSON-LD 포함)
lib/
  anboin/types.ts, model.ts (커튼·안개·문구 순수 함수), live.ts (자유 이동 URL·문구), data.ts, meta.ts
  places/core.ts           bbox·지역 판정·실시간 응답 계산 (순수 함수 · 단위 테스트)
  places/nationwide.ts     전국 캐시 로더 (server-only)
  data/anboin-v5.json      고정 4개 동네 실측 정적 데이터 (480KB)
  data/genrank-nationwide-ai.json  전국 70개 지역 AI 언급 가게 캐시 (644KB)
  links.ts                 GenRank 원문 · 카카오맵 링크
```

- `/api/places`는 `sw·ne bbox`(폭 3km 이하)만 받아 카카오 `category.json`(CE7/FD6, `rect`, size 15 × page 1~3 = 최대 45곳)을 호출하고 공식 `meta.total_count`를 그대로 씁니다. 10분 메모리 캐시(200개) + `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`.
- 전국 캐시 매칭은 장소 id 우선 · 좌표 bbox 포함 여부로 화면 안 AI 언급 수를 계산합니다. `KAKAO_REST_API_KEY`는 서버 환경변수로만 읽고 출력·로그하지 않습니다.
- 카카오맵 타일은 CSS 필터로 저채도 흑백 처리해 종이 지도처럼 만들고, 먹/주홍 핀의 대비를 살립니다.
- 카카오맵 JavaScript 키(`NEXT_PUBLIC_KAKAO_MAP_KEY`)는 브라우저 공개용이며 도메인 제한을 겁니다. 서버 비밀값은 두지 않습니다.

## 방법과 한계 (요약 — 앱 안 “방법” 모달에 전문)

1. **GenRank 쪽**: 질문 “성수 카페 추천해 줘” 등 8개 질문의 **2026-51주 답변 6개 모델 합집합**만 셉니다(4주 누적 아님). 모델: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing.
2. **카카오 쪽**: 반경 800m 카테고리 검색 `meta.total_count`가 “총 N곳”. 지도 핀은 좌표가 확인된 곳(성수 카페 317/317, 홍대 음식점 1,867/1,879 등)이며, 지도에 그린 핀 수와 배지 숫자를 일치시켰습니다.
3. **매칭**: 공백·기호를 지운 이름의 완전일치·포함관계 + 카테고리 일치만 인정(보수적). 유사도·토큰만 맞는 곳과 카카오에서 못 찾은 곳은 K에서 제외 → **안 보임 비율은 약간 낮게(보수적으로) 추정**됩니다.
4. **영업 상태 미포함**: 카카오 로컬 응답에는 폐업 여부가 없습니다. 지도에 등록·검색되는 장소를 그대로 셉니다.
5. **구 단위 질문**: GenRank 지역 질문은 구(區)마다 하나라, “건대”를 겨냥한 광진구 질문과 군자역 800m는 겹치지 않습니다(0곳의 이유이자 발견).
6. **자유 이동의 한계**: 전국 캐시는 GenRank가 이름을 부른 5,796건 중 카카오 좌표를 확인한 4,665곳(80.5%)만 씁니다. 카카오 로컬 category 검색은 화면당 최대 45곳만 돌려주므로 핀 수와 공식 `total_count`를 함께 표기합니다. 카카오 문서의 장소 id로 캐시를 매칭하므로, 키워드 매칭에서 다른 지점으로 잡힌 소수는 화면에 안 보일 수 있습니다. 자유 이동에서는 영업 상태·폐업 여부를 여전히 반영하지 않습니다.
7. **다른 출품과의 차이**: 폐업·줄 판정이나 코스 추천이 아니라, “살아 있는 동네 대부분을 AI가 부르지 않는다”는 사실을 커튼으로 밀어 확인하는 시각화입니다.

## 크레딧

- 데이터: [GenRank.com](https://www.genrank.com) API v2 · 카카오 로컬 · 카카오맵
- 타이포: Pretendard (SIL OFL) · Gowun Batang (SIL OFL)
- 디자인 규칙 참고: heydamir/unslop `cjk.md` (CC BY 4.0)
