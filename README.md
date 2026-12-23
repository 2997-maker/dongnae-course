# 안개 너머 가게

> **안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요**

성수역·천호역·군자역·홍대입구역 반경 800m의 카페·음식점 전수를 GenRank.com 2026-51주 6개 AI 모델의 답변과 대조해, **AI가 이름을 부른 가게는 왼쪽(「AI가 본 곳」), 부르지 않은 가게는 안개 뒤(「안개 너머」)**로 보여 주는 지도입니다. 화면 가운데 커튼을 왼쪽으로 밀면 안개가 걷히며 실제 동네 가게 핀들이 드러납니다.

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

---

## 화면과 기능 (2026-12-23 v5 단일 컨셉)

- **수직 안개 커튼 슬라이더** — 지도 위 커튼(기본 42%)을 포인터로 드래그하거나 `←/→`(Shift 10%p), Home/End로 움직입니다. 왼쪽은 AI가 본 가게(먹색 핀), 오른쪽은 안개에 덮인 안개 너머 가게(주홍 핀)가 드러나며, 커튼을 왼쪽으로 밀수록 안개가 걷힙니다. `prefers-reduced-motion`에서는 힌트 모션과 안개 드리프트를 끕니다.
- **핀 탭 → 하단 시트** — 안개 너머 가게는 `AI 6개 모델 언급 0회 · 2026-51주` 배지, 역까지 거리, 가장 가까운 AI 언급 가게와 거리, 카카오맵 링크를. AI가 본 가게는 `6개 모델 중 N곳 언급 · 최고 순위`, GenRank 원문 링크를 보여 줍니다.
- **동네 × 업종** — 성수 · 천호 · 군자 · 홍대 / 카페 · 음식점. 동네를 바꾸면 질문 문장과 0곳 설명도 함께 바뀝니다.
- **공유 URL** — `/seongsu/cafe`, `/gunja/cafe`, `/cheonho` … 와 `?split=62&place=771811963`(커튼 위치·선택 가게)으로 현재 화면을 그대로 공유합니다.
- **측정 방법과 한계** — 모달에서 8개 실측 표, 질문 문장, 매칭 규칙, 4주 누적, 한계를 확인합니다. 모든 화면에 `출처: GenRank.com` 표기.
- 디자인: 종이(`#F1EEE7`) · 먹(`#161616`) · 주홍(`#DE3F1A`), 한글 자간 0, 굵기 400/500/700, 4px 그리드, 모바일 `390×844` 풀블리드 지도(화면의 약 72~76%가 지도+커튼).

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

정적 JSON `lib/data/anboin-v5.json` 한 개로 동작합니다. 런타임 외부 API 호출·비밀값 없음.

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
  page.tsx                 / → 성수·카페
  [area]/page.tsx          /seongsu (기본 카페, ?kind=dining)
  [area]/[kind]/page.tsx   /seongsu/cafe, /gunja/dining … (generateStaticParams 8개)
  api/og/route.tsx         1200×630 공유 카드 (동네별 ?area=&kind=)
  api/health/route.ts      설정 상태 불리언
  sitemap.ts, robots.ts    / + 4개 동네 + 8개 동네×업종
components/
  AnboinApp.tsx            패널 · 커튼 핸들(role=slider) · 안개 · 하단 시트 · 공유 URL 동기화
  MapStage.tsx             카카오맵 SVG 오버레이(투영 동기화) / 키 없으면 간이 벡터 지도, 탭 → 가까운 핀
  MethodSheet.tsx          측정 방법과 한계
  AnboinScreen.tsx         서버 진입점 (JSON-LD 포함)
lib/
  anboin/types.ts, model.ts (커튼·안개·문구 순수 함수), data.ts (서버 로더), meta.ts (메타데이터)
  data/anboin-v5.json      실측 정적 데이터 (480KB)
  links.ts                 GenRank 원문 · 카카오맵 링크
```

- 지도 핀은 SVG 한 겹으로 그리고 카카오맵 `projection.pointFromCoords`로 매 프레임 위치를 동기화합니다(핀 DOM 5,000개를 만들지 않음). 커튼 좌우는 CSS `clip-path`로 자릅니다.
- 카카오맵 타일은 CSS 필터로 저채도 흑백 처리해 종이 지도처럼 만들고, 먹/주홍 핀의 대비를 살립니다.
- 카카오맵 JavaScript 키(`NEXT_PUBLIC_KAKAO_MAP_KEY`)는 브라우저 공개용이며 도메인 제한을 겁니다. 서버 비밀값은 두지 않습니다.

## 방법과 한계 (요약 — 앱 안 “방법” 모달에 전문)

1. **GenRank 쪽**: 질문 “성수 카페 추천해 줘” 등 8개 질문의 **2026-51주 답변 6개 모델 합집합**만 셉니다(4주 누적 아님). 모델: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing.
2. **카카오 쪽**: 반경 800m 카테고리 검색 `meta.total_count`가 “총 N곳”. 지도 핀은 좌표가 확인된 곳(성수 카페 317/317, 홍대 음식점 1,867/1,879 등)이며, 지도에 그린 핀 수와 배지 숫자를 일치시켰습니다.
3. **매칭**: 공백·기호를 지운 이름의 완전일치·포함관계 + 카테고리 일치만 인정(보수적). 유사도·토큰만 맞는 곳과 카카오에서 못 찾은 곳은 K에서 제외 → **안 보임 비율은 약간 낮게(보수적으로) 추정**됩니다.
4. **영업 상태 미포함**: 카카오 로컬 응답에는 폐업 여부가 없습니다. 지도에 등록·검색되는 장소를 그대로 셉니다.
5. **구 단위 질문**: GenRank 지역 질문은 구(區)마다 하나라, “건대”를 겨냥한 광진구 질문과 군자역 800m는 겹치지 않습니다(0곳의 이유이자 발견).
6. **다른 출품과의 차이**: 폐업·줄 판정이나 코스 추천이 아니라, “살아 있는 동네 대부분을 AI가 부르지 않는다”는 사실을 커튼으로 밀어 확인하는 시각화입니다.

## 크레딧

- 데이터: [GenRank.com](https://www.genrank.com) API v2 · 카카오 로컬 · 카카오맵
- 타이포: Pretendard (SIL OFL) · Gowun Batang (SIL OFL)
- 디자인 규칙 참고: heydamir/unslop `cjk.md` (CC BY 4.0)
