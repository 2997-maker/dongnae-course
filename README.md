# 안개 너머 가게

> **안개를 밀어 AI가 미처 못 봤던 우리 동네를 확인하세요**

**한 줄 요약** — 카카오맵에 등록된 동네 가게를 GenRank.com 2026-51주 6개 AI 모델의 답변과 대조해, **AI가 한 번도 이름을 부르지 않은 가게(성수 카페 317곳 중 294곳 · 92.7%)** 를 지도 위 안개 커튼으로 밀어 보여 주는 웹앱입니다. 가게마다 **개별 주소 `/place/[id]`** 가 있어 가게명·AI 언급 여부·개별 GenRank 원문 링크를 그대로 공유할 수 있습니다.

**대상 사용자 / 여는 순간** — 주말에 유명 핫플 줄 대신 조용한 동네 로컬 카페·식당을 찾거나, 새로 이사·출근한 동네 골목 가게를 발굴하고 싶을 때. 지도를 움직이거나 검색창에 **역·동네·주소**를 입력하면 그 화면의 카페·음식점을 AI 언급(왼쪽 「AI가 본 곳」)과 미언급(안개 뒤 「안개 너머」)으로 나눠 보여 줍니다.

**v5.4 (2026-12-24): 가게별 개별 URL `/place/[id]` · 빈 결과/느린 응답/오류 상태 UI · 모바일·데스크톱 스크린샷 증빙·실행/API 안내.** 두 정적 데이터(`lib/data/anboin-v5.json` · `lib/data/genrank-nationwide-ai.json`)의 실제 가게 **10,184곳**에 카카오 장소 id 기반 고유 주소를 부여하고, 가게마다 고유 `<title>`·`<meta description>`·OG/Twitter·canonical·JSON-LD(`CafeOrCoffeeShop`/`Restaurant` + `isBasedOn GenRank.com`)를 생성합니다. 첫 화면과 라이브 목록·가게 시트의 카드마다 `상세 ↗`(`/place/[id]`) 링크가 붙고, `sitemap.xml` 에 대표 가게 87곳 URL이 추가됩니다(총 100 URL). 지도·검색에는 **느린 응답(>1.2s) 얇은 안내 배너**, **빈 결과(성수로 돌아가기 · 지도 축소 · 검색어 지우기)**, **오류(가게 정보를 가져오지 못했어요 + 다시 시도)** 상태를 명시적으로 구현하고 Vitest 로 검증합니다.

**v5.3 (2026-12-24): 첫 HTML(SSR) 실측 렌더 · 발견 뒤 행동(저장/가봤어요/공유) · 주간 자동 갱신.** 첫 화면 `/` 의 서버 렌더 HTML에 대표 동네 실측 스냅샷과 대표 AI 언급 가게 5곳·안개 너머 가게 5곳, 개별 GenRank.com 원문 링크(`https://www.genrank.com/ko-kr/e/{entityId}`), 카카오맵 링크, 측정 주(`2026-51주`), 타깃/여는 순간 문구를 먼저 그리고, 카카오 지도 JS가 로드되면 그 자리를 실시간 지도로 바꿉니다. 카페/음식점 목록 시트에서 **저장**·**가봤어요** 토글(localStorage `anboin-keep-v1`, 상단 `저장 N · 방문 M` 배지 → 저장 목록 모달), **공유 링크 복사**, 카카오맵 열기를 바로 할 수 있습니다. 저장한 안개 너머 가게에는 `2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정` 상태를 표시합니다(없는 주간 변동 수치는 지어내지 않음).

**v5.2 (2026-12-23): 고정 동네 칩(`성수 · 천호 · 군자 · 홍대`)을 완전히 없앴습니다.** 모든 위치가 하나의 실제 지도이고, 첫 화면(`/`)부터 성수 일대(37.5445, 127.0560 · 레벨 4)에서 시작하는 순수 실시간 지도입니다. 검색창(`역·동네·주소 검색`)에 입력하면 `/api/search` 가 상위 7개 결과를 돌려주고, 고른 곳으로 지도가 이동해 `/api/places` 로 바로 다시 셉니다. 옛 동네 주소(`/seongsu`, `/seongsu/cafe`, `/cheonho`, `/gunja`, `/hongdae` 등)는 정적 SEO 메타를 유지한 채 같은 지도를 그 동네 좌표에서 열어 줍니다.

배포: **https://dongnae-course.vercel.app** (GenRank.com 개발·영상 공모전 2027, 참가 번호 0251)

---

## 화면 미리보기 — 실제 라이브 캡처 (`docs/screenshots/`)

| 모바일 390×844 (2x) | 데스크톱 1440×900 |
|---|---|
| ![모바일 홈 — 지도·안개 커튼·하단 목록 시트](docs/screenshots/mobile-home.png) | ![데스크톱 홈 — 좌측 패널 + 지도 + 2칸 목록 시트](docs/screenshots/desktop-home.png) |
| ![모바일 가게 개별 페이지 /place/[id]](docs/screenshots/mobile-place.png) | ![모바일 저장한 가게 모달](docs/screenshots/mobile-saved.png) |

- `docs/screenshots/mobile-home.png` — 390×844@2x 라이브 홈: 상단 핵심 수치(`현재 화면 카페 N곳 중 X% 안 보임`), 안개 커튼 지도, 하단 실측 목록 시트. 카드마다 `상세 ↗`·`GenRank 원문 ↗`·`카카오맵 ↗`·`저장`·`가봤어요`.
- `docs/screenshots/mobile-place.png` — 390×844@2x 가게 개별 페이지 `/place/145791269`(어니언 성수 — `AI가 본 곳 · 6개 모델 중 4곳 언급 · 최고 1위`), `지도에서 이 위치 보기`·카카오맵·GenRank 원문/지역 질문 링크·저장/가봤어요/공유·측정 정보·같은 동네 다른 가게.
- `docs/screenshots/mobile-saved.png` — 390×844@2x `저장한 가게` 모달(`저장 2 · 방문 1`, `2026-51주 기준 저장됨 · 다음 주 AI 진입 비교 예정`).
- `docs/screenshots/desktop-home.png` — 1440×900 데스크톱 홈: 좌측 400px 패널 + 지도, 2칸 목록 시트(왼쪽 AI가 본 곳 ｜ 오른쪽 안개 너머).

모바일 390×844 실측 레이아웃: 상단 패널(브랜드·`저장 N · 방문 M`·방법 / 검색창+카페·음식점 토글 / 핵심 수치) 약 186px, 지도 약 54%(목록 시트 36dvh, `접기` 시 100%), 가게 상세 페이지는 좌우 여백 16px · 본문 폭 390px(가로 넘침 0px), 터치 목표 최소 36px(`저장`·`가봤어요`·`공유 링크 복사` 40px, `지도에서 이 위치 보기` 44px).

---

## 빠른 시작 — 로컬 실행

```bash
npm install
cp .env.example .env.local   # 아래 변수 이름만 채운다 — 값은 커밋·문서·로그에 쓰지 않는다
npm run dev                  # http://localhost:3000
npm test                     # Vitest 132개 (12개 파일)
npm run build                # 프로덕션 빌드 (대표 가게 SSG 포함 105페이지)
```

`.env.local` 변수 **(이름만 표기)**:

| 변수 | 쓰임 | 필수 여부 |
|---|---|---|
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 브라우저에 노출되는 카카오맵 JavaScript 키(도메인 제한). 비어 있으면 간이 벡터 지도로 동작 | 선택 |
| `NEXT_PUBLIC_SITE_URL` | 공개 오리진 — canonical·og:image 절대 URL·robots.txt·sitemap.xml (미설정 시 `VERCEL_URL` → `http://localhost:3000`) | 선택 |
| `KAKAO_REST_API_KEY` | **서버 전용** 카카오 로컬 REST API 키 — `/api/places`·`/api/search` 만 읽는다. 비어 있으면 두 API 가 503 | 지도·검색 사용 시 |
| `GENRANK_API_KEY` | 주간 갱신 스크립트(`scripts/collect-genrank-nationwide.py`·`refresh-genrank-week.py`) 전용. 런타임에서는 쓰지 않는다. GitHub Actions 에서는 저장소 secret `GENRANK_API_KEY` | 스크립트만 |

검증 명령:

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

---

## 실제 호출 API 경로 (런타임 · 빌드 · 주간 갱신)

키 값은 코드·문서·커밋에 쓰지 않습니다. GitHub Actions 에서는 저장소 secret `GENRANK_API_KEY`(필수)·`KAKAO_REST_API_KEY`(선택)로만 주입합니다.

| 구분 | 메서드 · 경로 | 인증 | 코드 위치 |
|---|---|---|---|
| GenRank v2 — 주간 지역 질문 답변 (70개 지역 × 카페·음식점 = 140질문) | `GET https://www.genrank.com/api/v2/questions/{leaf}--{regionSlug}/results?language=ko` · `leaf` = `places-cafes`(카페) · `places-dining`(음식점) · 예) `seoul-seongdong`, `seoul-mapo`, `seoul-gangdong`, `seoul-gwangjin` | `Authorization: Bearer $GENRANK_API_KEY` | `scripts/collect-genrank-nationwide.py`, `scripts/refresh-genrank-week.py` |
| GenRank 공개 — 가게 개별 원문 | `https://www.genrank.com/ko-kr/e/{entityId}` | 없음 (공개) | `lib/links.ts` `genrankEntityUrl()` · `/place/[id]` |
| GenRank 공개 — 지역×카테고리 원문 | `https://www.genrank.com/ko-kr/c/{leaf}/r/{regionSlug}` | 없음 (공개) | `lib/links.ts` `genrankLeafRegionUrl()` · `/place/[id]` |
| 카카오 로컬 — 지도 화면 실시간 조회 | `GET https://dapi.kakao.com/v2/local/search/category.json` (`category_group_code=CE7/FD6`, `rect`, `size=15`, `page=1..3`) | `Authorization: KakaoAK $KAKAO_REST_API_KEY` (서버 전용) | `app/api/places/route.ts` |
| 카카오 로컬 — 역·동네·주소 검색 | `GET https://dapi.kakao.com/v2/local/search/keyword.json` + 필요 시 `GET .../address.json` 1회 | 위와 같음 | `app/api/search/route.ts`, `lib/search/core.ts` |
| 카카오 로컬 — 반경 800m 표본 핀 수집(스크립트) | `GET .../category.json` (`rect` 사분면 분할) · 좌표 매칭 `GET .../keyword.json` | 위와 같음 | `scripts/collect-kakao-pins.py`, `scripts/collect-nationwide-coords.py` |
| 내부 API — 지도 화면 실시간 대조 | `GET /api/places?kind=cafe\|dining&swLat=&swLng=&neLat=&neLng=&cx=&cy=&z=` | 없음 | `app/api/places/route.ts` → `LivePlacesResponse`(`total`·`aiCount`·`invisible`·`pct`·`shown`·`aiPins`·`places`·`region`) |
| 내부 API — 역·동네·주소 검색 자동완성 | `GET /api/search?q={검색어}` | 없음 | `app/api/search/route.ts` (상위 7개 `results`) |
| 내부 API — 헬스 체크 | `GET /api/health` | 없음 | `app/api/health/route.ts` → `{ ok, service, data, kakaoMap, week }` (비밀값 없음) |
| 내부 API — 공유 카드(OG) | `GET /api/og?place={id}` · `GET /api/og?area={areaId}&kind={cafe\|dining}` | 없음 | `app/api/og/route.tsx` (1200×630) |
| 페이지 — 가게 개별 주소 | `GET /place/{카카오 장소 id}` — 대표 87곳 SSG(`generateStaticParams`), 나머지 실제 가게 id 요청 시 SSR, 없는 id `notFound()` 404 | 없음 | `app/place/[id]/page.tsx` |
| 페이지 — 옛 동네 별칭 | `GET /{area}` · `GET /{area}/{kind}` (seongsu·cheonho·gunja·hongdae × cafe·dining) | 없음 | `app/[area]/page.tsx`, `app/[area]/[kind]/page.tsx` |
| 메타 — 사이트맵·robots | `GET /sitemap.xml` (홈·동네 12 + 대표 가게 87 = 100 URL) · `GET /robots.txt` | 없음 | `app/sitemap.ts`, `app/robots.ts` |

**GenRank 응답 → 데이터 결합/검증 방식**

1. 응답의 `week_start` 가 대상 주(예: `2026-12-20` = 2026-51주)와 같은지 확인하고, `responses[]` 중 `entities[].role == "answer"` 인 엔티티만 이번 주 언급으로 셉니다(6개 모델 합집합, 모델명은 응답의 `models[].name`).
2. 엔티티 이름을 카카오 로컬 `keyword.json` 으로 찾아 좌표를 붙이되, **주소의 시군구가 지역과 같고 이름이 완전일치·포함관계(보수적)일 때만** 채택합니다. 비슷한 이름(편집거리·토큰)과 카카오에서 못 찾은 곳은 제외하므로 “안 보임” 비율은 약간 낮게 나옵니다. 시군구 경계 상권(사당·신촌 등)만 1.5km 이내에서 보충합니다.
3. 실시간 지도(`/api/places`)는 화면 bbox의 카카오 로컬 `category.json` 응답(최대 45곳 + 공식 `meta.total_count`)을 전국 GenRank 캐시의 **카카오 장소 id** 와 맞붙여 화면 안 AI 언급 수·안개 너머 수를 계산합니다. GenRank 캐시에 없거나 좌표를 확인하지 못한 가게는 “안개 너머”로 셉니다.
4. 대표 4개 동네 반경 800m 표본(`lib/data/anboin-v5.json`)은 `scripts/source/genrank-2026-51/a-*.json`(GenRank 원자료) + `scripts/collect-kakao-pins.py` 격자 수집 결과를 `scripts/build-anboin-data.py` 로 합친 값입니다. 모든 수치는 `tests/` 에서 실측값으로 검증합니다(317/23/92.7% 등).
5. 가게 개별 페이지 레지스트리(`lib/anboin/places.ts`)는 두 정적 JSON 을 카카오 장소 id 로 합쳐 **10,184곳**을 만듭니다. 같은 id 가 표본 AI·전국 AI·표본 안개에 겹치면 `표본 AI > 전국 AI(같은 업종일 때만) > 표본 안개` 순으로 한 레코드로 합치고, 표본에서는 안개 너머였으나 전국 캐시에서 같은 업종의 AI 언급으로 확인된 곳은 AI 로 바로잡습니다. 모든 가게의 `<title>` 중복 0을 테스트로 보장합니다.
6. 검증: `npm run typecheck`(`tsc --noEmit`), `npm run lint`, `npm test`(Vitest 132개 — 레지스트리·메타·JSON-LD·SSR·상태 UI·지도/검색/저장 회귀), `npm run build`(105페이지 정적 생성).

---

## 빈 결과 · 느린 응답 · 오류 처리 (v5.4)

| 상태 | 조건 | 사용자 화면 | 동작 |
|---|---|---|---|
| **느린 응답** | `/api/places` 대기 > **1.2초**(`SLOW_RESPONSE_MS = 1200`) · 검색 > 1.2초 | 하던 데이터(스냅샷·직전 핀·수치)는 그대로 두고 지도 상단에 **얇은 안내 배너** — `주변 가게 정보를 불러오는 중이에요… (잠시만 기다려 주세요)` (검색 드롭다운: `검색 결과를 찾는 중이에요… (잠시만 기다려 주세요)`) | 응답 도착·오류 시 배너 자동 제거 (`lib/anboin/live.ts` `slowNoticeText`, `AnboinApp` `useSlowFlag`) |
| **빈 결과 (화면 내 0곳)** | `/api/places` `ready` && `total === 0` && `!tooWide` (`isEmptyLive`) | 지도 상단 카드 `이 화면엔 카페가 0곳이에요` + 이유(`현재 화면 안에 카카오맵에 등록된 카페가 없습니다…`) + **`성수로 돌아가기`** · **`지도 축소`** · (검색어가 있으면) **`검색어 지우기`** 버튼. 목록 시트도 같은 안내로 바뀜 | `성수로 돌아가기` → 성수 기본 좌표(37.5445, 127.0560 · z=4)로 이동 · `지도 축소` → 한 단계 넓게(z+1, 3km 조회 한도를 넘으면 안내 토스트) · `검색어 지우기` → 검색어·결과 초기화 |
| **빈 검색** | `/api/search` `results.length === 0` | 드롭다운 `검색 결과가 없어요` + `역·동네·주소 이름을 조금 더 길게 입력하거나 다른 이름으로 검색해 보세요.` + **`검색어 지우기`** | 검색어·결과 초기화 후 드롭다운 닫힘 |
| **오류** | `/api/places` 실패(네트워크·400·502·503) | 카드 **`가게 정보를 가져오지 못했어요`** + 이유 + **`다시 시도`** · `성수로 돌아가기`. 실패해도 기존 스냅샷 데이터는 유지 | `다시 시도` → 마지막 화면 그대로 `/api/places` 재요청(`retryLive`) |
| **검색 오류** | `/api/search` 실패 | 드롭다운 **`가게 정보를 가져오지 못했어요`** + **`다시 시도`** | 같은 검색어로 재요청(`runSearch`) |
| **너무 넓게 줌아웃** | 뷰포트 폭 > 3km (`MAX_SPAN_M = 3000`) | `지도를 조금 더 확대해 안개 너머 가게를 확인하세요` (`FREE_GUIDE_MESSAGE`) | 카카오 호출 없이 즉시 안내(`tooWideResponse`) |
| **라우트 오류** | 화면 렌더 중 예외 | `app/error.tsx` — `안개가 잠시 짙어졌습니다` + `다시 불러오기` | `reset()` |
| **없는 가게 id** | `/place/{없는 id}` · 숫자가 아닌 id | 404 (`app/not-found.tsx` — `여긴 안개 너머에 없습니다`) | `notFound()` · 메타 `robots: noindex` |

상태 문구·판정은 순수 함수(`slowNoticeText`, `isEmptyLive`, `describeLive`, `buildLiveResponse`)로 분리했고, 각 상태를 Vitest 로 검증합니다 — `tests/live.test.ts`(느린 응답·빈 결과 판정, 오류 문구), `tests/render.test.tsx`(느린 응답 배너·느린 검색·빈 결과 3버튼 동작·빈 검색 지우기·오류 재시도·검색 오류 재시도).

---

## 주간 자동 갱신 워크플로 (`weekly-genrank-refresh.yml`)

`.github/workflows/weekly-genrank-refresh.yml` — 매주 월요일 09:00 KST(`cron: '0 0 * * 1'`) + 수동 실행(`workflow_dispatch`, `week_start` 입력).

1. `secrets.GENRANK_API_KEY` 가 없으면 아무것도 하지 않고 안내(notice)만 남기고 종료합니다(`skip`).
2. `python3 scripts/refresh-genrank-week.py [--week-start YYYY-MM-DD]` — 대상 주(기본: 가장 최근 일요일 = GenRank `week_start`)의 지역 질문 140개를 GenRank API v2 에서 받아 `scripts/.cache/weekly/<주>/q-*.json` 에 저장하고, 아직 그 주 답변이 게시되지 않았으면(응답 `week_start` 불일치) 변경 없이 안내만 출력합니다. 지난주 캐시의 `(지역|업종|엔티티) → 좌표`를 이어 받고, 새로 등장한 가게만 `secrets.KAKAO_REST_API_KEY` 가 있을 때 카카오 키워드 검색으로 매칭합니다(없으면 지난주 좌표만 유지).
3. `scripts/build-nationwide-ai.py` 의 `build()` 로 `lib/data/genrank-nationwide-ai.json` 을 다시 쓰고, 지역 목록을 `scripts/source/genrank-<주>/nationwide-regions.json` 에 남깁니다. 다음 빌드부터 `/place/[id]` 레지스트리·사이트맵·메타가 새 캐시를 그대로 반영합니다.
4. `lib/data/genrank-nationwide-ai.json` 또는 `scripts/source` 가 바뀌었으면 `chore/weekly-genrank-refresh-<주>` 브랜치에 커밋·푸시하고 `gh pr create` 로 PR 을 엽니다(변경 없으면 PR 없음). 사람이 수치를 확인하고 병합합니다. 저장소 Settings → Actions 에서 `GITHUB_TOKEN` 의 PR 생성이 막혀 있으면 워크플로 대신 로컬에서 `GENRANK_API_KEY=… python3 scripts/refresh-genrank-week.py` 후 직접 PR 을 올리면 됩니다.
- 대표 4개 동네 반경 800m 전수 표본(`anboin-v5.json`)은 카카오 핀 재수집(`KAKAO_REST_API_KEY=… npm run data:pins && npm run data:build`)이 함께 필요해 이 워크플로에 포함하지 않았습니다(PR 본문에도 명시). 전국 캐시가 먼저 새 주로 바뀌면 첫 화면 스냅샷은 자기 측정 주(`2026-51주 실측`)를 그대로 표기하고, 실시간 지도는 새 주(전국 캐시 `meta.week`) 기준으로 셉니다 — 둘 다 자기 측정 주를 숨기지 않습니다.

---

## 핵심 실측 숫자 — 대표 4개 동네 전수 표본 (2026-51주 · 반경 800m · 보수적 이름 매칭)

> 첫 화면은 실시간 지도이고, 서버 렌더 첫 HTML에 아래 대표 4개 동네 실측 스냅샷(성수 카페 기준)과 대표 가게 목록·개별 GenRank 링크가 먼저 그려집니다(정적 `lib/data/anboin-v5.json`). 실시간 응답이 도착하면 `현재 화면 카페 N곳 중 X% 안 보임`으로 바뀝니다.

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

## 전국 캐시 (GenRank 2026-51주 · 모든 화면 실시간 대조)

| 항목 | 값 |
|---|---:|
| GenRank 지역 질문 | **70개 지역** (67개 시군구 + 시군구가 없는 제주·세종·울산) × 카페·음식점 = **140개 질문** |
| 6개 모델이 이름을 부른 가게 (지역×업종 엔티티 합집합) | **5,796건** (카페 2,465 · 음식점 3,331) |
| 카카오 좌표를 확인한 가게 (정적 캐시 `lib/data/genrank-nationwide-ai.json`, 644KB) | **4,665곳** (카페 1,923 · 음식점 2,742 · 80.5%) — 경계 상권 54곳 포함 |
| 가게 개별 페이지 레지스트리 (`lib/anboin/places.ts`) | **10,184곳** — 표본 4개 동네 AI 81 + 안개 너머 5,598 + 전국 AI 4,665(중복 id 합침) |
| 대표 가게 `/place/[id]` (SSG + `sitemap.xml`) | **87곳** — 표본 8개 동네×업종 AI 5 + 안개 5, 전국 70개 지역 최다 언급 1곳씩 상위 20 |
| 예) 강남역 화면(390×844 · 레벨 4) 카페 | 카카오 total 266곳 중 AI 언급 **13곳** → **95.1% 안 보임** (지도 핀 50곳) |
| 예) 부산 서면역 화면 카페 | 카카오 total 275곳 중 AI 언급 **10곳** → **96.4% 안 보임** (지도 핀 48곳) |
| 예) 제주 애월 화면 카페 | 카카오 total 5곳 중 AI 언급 **1곳**(인디고인디드) → **80.0% 안 보임** |

- 어느 화면이든 `/api/places` 가 화면의 bbox로 카카오 로컬 카테고리 검색(CE7/FD6, 최대 3페이지 45곳 + 공식 `meta.total_count`)을 부르고, 전국 캐시와 대조합니다. `장소 id`로 매칭하며 화면 안 AI 언급 수는 **좌표가 확인된 전국 캐시** 기준입니다. 좌표를 못 찾은 나머지 1,131건은 화면 안 AI 수에 들어가지 않으므로 “안 보임” 비율은 약간 낮게 나옵니다(보수적).
- 카카오 로컬 카테고리 검색은 질의당 최대 45곳만 돌려주므로, 지도에 그린 핀 수(`지도 핀 N곳`)와 공식 `total_count`(`전체 N곳`)를 항상 함께 표시합니다.

---

## v5.4 — 가게별 개별 URL `/place/[id]`

- **레지스트리** `lib/anboin/places.ts` (server-only): `lib/data/anboin-v5.json`(표본 4개 동네) + `lib/data/genrank-nationwide-ai.json`(전국 70개 지역 AI 언급 캐시)을 카카오 장소 id 로 합쳐 **10,184곳**. 순수 문구·메타·JSON-LD 빌더는 `lib/anboin/place.ts`(`placeTitle`, `placeDescription`, `buildPlaceMetadata`, `buildPlaceJsonLd`, `mapLinkForPlace`, `placePath` …).
- **라우트** `app/place/[id]/page.tsx`: 대표 87곳은 `generateStaticParams` 로 빌드 시 정적 생성(SSG), 나머지 실제 가게 id 는 요청 시 서버 렌더(SSR) 후 캐시, 없는 id·숫자가 아닌 id 는 `notFound()` 404.
- **가게마다 고유 메타**: `<title>`(예: `어니언 성수 — 6개 AI 모델 중 4곳 언급 · 최고 1위 · 성동구 성수`), `<meta description>`, OG/Twitter(`twitter:card=summary_large_image`), `canonical=/place/{id}`, `og:image=/api/og?place={id}`(가게명·언급 여부를 그린 1200×630 카드). 전체 10,184곳 제목 중복 0(테스트 검증).
- **JSON-LD**: `@graph` = ① `CafeOrCoffeeShop`(카페) 또는 `Restaurant`(음식점) — `name`, `url`, `description`, `address`(시도·시군구·동네), `geo`(위도·경도), `additionalProperty`(AI 언급 모델 수·최고 순위·측정 주·분류), **`isBasedOn` `{ "@type": "WebSite", "name": "GenRank.com", "url": … }`**(AI 가게는 개별 `genrank.com/ko-kr/e/{entityId}`, 안개 가게는 지역 질문 URL), `sameAs`, `potentialAction`(지도에서 이 위치 보기) ② `BreadcrumbList`.
- **화면 내용**: 가게명 · 업종 · 지역/주소(`서울 성동구 성수 일대 · 성수역에서 186m` 또는 `서울 강남구`) · 측정 주(`2026-51주`, 2026-12-20 시작) · AI 언급 여부(`6개 모델 중 4곳 언급 · 최고 1위` 또는 **`6개 AI 모델 언급 0회 — 안개 너머 가게`** + 가장 가까운 AI 언급 가게/거리 + 표본 동네 반경 800m 수치) · **개별 `genrank.com/ko-kr/e/{entityId}` 링크**(해당 시) · 지역 질문 원문 링크 · **카카오맵에서 보기** · **저장 / 가봤어요 / 공유 링크 복사**(지도와 같은 localStorage `anboin-keep-v1`, `components/PlaceActions.tsx`) · **`지도에서 이 위치 보기`** (`/?lat=…&lng=…&z=4&kind=…`) · 측정 정보 표 · 같은 동네 다른 가게 6곳 링크.
- **지도 → 상세 연결**: 첫 화면 SSR 실측 목록·라이브 목록 행(`components/StoreRow.tsx`)과 가게 시트마다 `상세 ↗`(`/place/{id}`) 링크. `sitemap.xml` 에 대표 가게 87 URL 추가(총 100 URL).

## 화면과 기능 (v5.4 — 순수 지도 · 검색 · 실측 목록 · 저장/가봤어요/공유 · 가게 개별 페이지)

- **첫 HTML부터 실측**(v5.3) — 지도 자리에 성수 일대 실측 프리뷰(`92.7% 안 보임`·AI가 본 곳 23곳·안개 너머 294곳)를 먼저 그리고, 하단 목록 시트에 AI 언급 대표 5곳과 안개 너머 대표 5곳을 서버에서 렌더합니다(각 카드에 `상세 ↗`·GenRank 원문·카카오맵·저장·가봤어요). 카카오 지도 JS가 로드되면 실시간 지도로 바뀝니다.
- **하단 실측 목록 시트** — 첫 화면부터 열려 있고 `접기` 로 닫을 수 있습니다. 실시간 응답이 오면 그 화면의 AI 언급 가게(최대 8)·안개 너머 가게(최대 8)로 바뀝니다. 빈 결과면 시트도 빈 상태 안내로 전환합니다.
- **저장 · 가봤어요 · 공유** — 행/가게 시트/가게 상세 페이지에서 토글, 상단 `저장 N · 방문 M` 배지 → `저장한 가게` 모달(목록·`지도에서 보기`·공유·상태), `공유 링크 복사` + 토스트.
- **가게 상세 페이지** `/place/[id]` — 위 v5.4 절 참고. 모바일은 종이 톤 단일 컬럼(좌우 16px), 데스크톱은 최대 760px 중앙 컬럼 · 링크 가로 배치.
- **고정 동네 없음** — 상단 `성수 · 천호 · 군자 · 홍대` 칩과 `자유 이동` 구분을 없앴습니다. 첫 화면(`/`)은 성수 일대(37.5445, 127.0560)에서 시작합니다(모바일·일반 데스크톱 레벨 4, 화면 폭 1,450px 이상만 레벨 3).
- **검색창 (`역·동네·주소 검색`)** — 220ms 디바운스로 `/api/search?q=` 드롭다운(상위 7개). “망원동”처럼 동네 이름이면 주소 검색의 지역 중심 좌표가 첫 결과로 서고, 고르면 지도가 그 좌표로 이동해 `/api/places` 를 다시 부릅니다. ↑/↓·Enter·Esc 키보드 지원. 결과 없음/오류/느린 응답 상태 문구 포함.
- **수직 안개 커튼 슬라이더** — 지도 위 커튼(기본 42%)을 포인터로 드래그하거나 `←/→`(Shift 10%p), Home/End로 움직입니다. 왼쪽은 AI가 본 가게(먹색 핀), 오른쪽은 안개에 덮인 안개 너머 가게(주홍 핀). `prefers-reduced-motion` 에서는 힌트 모션과 안개 드리프트를 끕니다.
- **지도 이동 (팬·줌)** — 멈추면(`idle`, 450ms 디바운스) 현재 뷰포트 bbox로 `/api/places` 를 호출합니다. 상단 숫자는 `현재 화면 카페 394곳 중 96.4% 안 보임`처럼 실시간 갱신되고 `지도 핀 50곳 · 전체 394곳`을 작고 투명하게 병기합니다. 1.2초 넘게 기다리면 기존 데이터를 둔 채 얇은 안내 배너가 뜹니다.
- **너무 넓게 줌아웃하면** 화면 폭 3km 초과 시 카카오를 호출하지 않고 “지도를 조금 더 확대해 안개 너머 가게를 확인하세요” 안내만 띄웁니다(과호출 방어). 빈 결과 카드의 `지도 축소`는 한 단계 넓게(z+1) 조회하고, 3km를 넘으면 안내 토스트를 띄웁니다.
- **내 위치** — 지도 우측 하단 `내 위치` 버튼. `navigator.geolocation.getCurrentPosition` 으로 지도를 옮기고 그 자리의 안개 너머 가게를 즉시 불러옵니다. 권한을 거부하면 부드러운 토스트로 안내합니다.
- **공유 URL** — `/?lat=37.4979&lng=127.0276&z=4&kind=cafe&split=42&place=…`. 지도를 움직이거나 검색하면 주소창이 지금 화면으로 바뀌고, 링크를 열면 그 동네·그 커튼 위치 그대로 열립니다.
- **옛 동네 주소** — `/seongsu`, `/seongsu/cafe`, `/cheonho`, `/gunja`, `/hongdae` 등은 404 없이 정적 SEO 메타(제목·OG·JSON-LD)를 유지한 채, 같은 순수 지도를 그 동네 좌표에서 열어 줍니다.
- **업종 토글** — 카페·음식점을 누르면 같은 화면을 그 자리에서 실시간 재조회합니다.
- **핀 탭 → 하단 시트** — 안개 너머 가게는 `AI 6개 모델 언급 0회 · 2026-51주` 배지, 화면 중심까지 거리, 가장 가까운 AI 언급 가게와 거리, `상세 페이지 ↗`·카카오맵 링크·저장/가봤어요/공유 링크 복사. AI가 본 가게는 `6개 모델 중 N곳 언급 · 최고 순위`, GenRank 원문 링크, `상세 페이지 ↗`.
- **측정 방법과 한계** — 모달에서 8개 실측 표, 지금 화면 시군구의 GenRank 질문과 원문 링크, 매칭 규칙, 지도·검색·캐시 구조, 한계를 확인합니다. 모든 화면에 `출처: GenRank.com` 표기.
- 디자인: 종이(`#F1EEE7`) · 먹(`#161616`) · 주홍(`#DE3F1A`), 한글 자간 0, 굵기 400/500/700, 4px 그리드, 모바일 `390×844` 풀블리드 지도(패널 약 186px · 지도 약 54%, 시트를 접으면 100%). 출처 칩은 우측 하단(내 위치 버튼은 그 위).

## SSR 첫 화면 + 라이브 지도 구조

- **서버 렌더(첫 HTML)**: `app/page.tsx` 가 `buildSnapshot('seongsu')`(`lib/anboin/snapshot.ts` ← `anboin-v5.json`)을 만들어 `AnboinScreen` → `AnboinApp` 에 넘깁니다. React Server Components 렌더 결과에 (1) 핵심 수치 `92.7%`·`성수 일대 카페 317곳 중`·`AI가 본 곳 23곳 · 안개 너머 294곳 · 4주 누적 85.8%`, (2) 지도 자리 정적 프리뷰(`SnapshotPreview`), (3) 하단 실측 목록 시트(개별 `genrank.com/ko-kr/e/…` 링크 5개·카카오맵 링크·저장/가봤어요 버튼·`상세 ↗` `/place/[id]` 링크·지역 질문 원문 링크·타깃 문구), (4) `WebApplication` + `Dataset` JSON-LD가 모두 들어 있습니다(`lib/anboin/snapshot.ts` `buildHomeJsonLd`). 카카오 지도 JS·`/api/places` 응답이 도착하기 전에도 “불러오는 중” 빈 화면이 보이지 않습니다.
- **하이드레이션 후**: `MapStage` 가 카카오 지도를 초기화하고(`data-map="kakao"`, 키가 없으면 간이 지도 `fallback`), 450ms idle 디바운스로 `/api/places` 를 불러 실시간 수치·핀으로 갈아 끼웁니다. 실시간 응답이 도착하면 스냅샷은 사라지고 목록 시트도 그 화면의 AI 언급 가게(개별 GenRank 원문)와 안개 너머 가게로 바뀝니다. 공유 URL(`?lat=&lng=&z=&kind=&split=&place=`)로 열면 스냅샷 없이 그 좌표의 실시간 지도로 시작합니다.
- **가게 개별 페이지(`/place/[id]`)**: 서버 컴포넌트가 레지스트리에서 가게를 찾아(없으면 `notFound()`) 메타·JSON-LD·본문을 그리고, 저장/가봤어요/공유 버튼만 `PlaceActions` 클라이언트 컴포넌트가 맡습니다. `지도에서 이 위치 보기` 는 `/?lat=…&lng=…&z=4&kind=…` 로 첫 화면의 실시간 지도를 그 좌표에서 엽니다.
- **모바일(390×844)**: 상단 패널 약 186px, 지도 약 54%(목록 시트를 `접기` 로 닫으면 100%), 하단 실측 목록 시트 최대 36dvh(내부 스크롤). 상태 카드(`.ab-state`)·느린 응답 배너는 지도 상단 중앙(상단 배지 아래)에 뜨고, 시트에 가려지지 않습니다.
- **데스크톱(≥900px)**: 좌측 400px 패널 + 지도. 하단 목록 시트는 44dvh 두 칸(AI가 본 곳 ｜ 안개 너머)으로 펼쳐지고, 시트가 열려도 보이는 지도 영역이 56% 이상 남습니다.

## 아키텍처

```
app/
  page.tsx                 / → 순수 실시간 지도 (기본 중심 성수 일대 · ?lat=&lng=&z=&kind=&split=)
  place/[id]/page.tsx      가게 개별 페이지 — 대표 87곳 SSG + 나머지 SSR · 고유 메타·JSON-LD · 없는 id 404
  [area]/page.tsx          옛 동네 별칭 /seongsu (정적 SEO 메타 → 같은 지도를 그 좌표에서)
  [area]/[kind]/page.tsx   /seongsu/cafe, /gunja/dining … (generateStaticParams 8개 · 정적 SEO 메타)
  api/places/route.ts      지도 화면 실시간 조회 (카카오 category 3페이지 + 전국 캐시 매칭 + 지역 질문)
  api/search/route.ts      역·동네·주소 검색 (카카오 keyword + 필요시 address 1회 → 상위 7개)
  api/og/route.tsx         1200×630 공유 카드 (?place={id} 가게별 · ?area=&kind= 동네별)
  api/health/route.ts      설정 상태 불리언
  error.tsx, not-found.tsx 라우트 오류(다시 불러오기) · 404
  sitemap.ts, robots.ts    / + 4개 동네 + 8개 동네×업종 + 대표 가게 87 (/place/[id])
components/
  AnboinApp.tsx            패널 · 검색창(자동완성·빈/오류/느린 상태) · 커튼 핸들 · 안개 · 하단 시트 · 내 위치 · URL 동기화 · 저장/가봤어요/공유 · 느린 응답 배너 · 빈 결과/오류 상태 카드
  MapStage.tsx             카카오맵 SVG 오버레이(투영 동기화) · idle 감지(450ms) · flyTo / 키 없으면 간이 지도 · 로드 전 실측 프리뷰 슬롯
  SnapshotPreview.tsx      첫 HTML 지도 자리 정적 실측 프리뷰(왼쪽 AI가 본 곳 ｜ 오른쪽 안개 너머)
  StoreRow.tsx             가게 한 줄 — 이름·메타·상세 ↗(/place/[id])·개별 GenRank 원문/카카오맵 링크·저장/가봤어요/공유·측정 주 상태
  PlaceActions.tsx         가게 상세 페이지 전용 — 저장/가봤어요/공유 링크 복사 (지도와 같은 localStorage)
  KeepSheet.tsx            저장한 가게 모달(저장·가봤어요 목록 · 지도에서 보기 · 상태 문구)
  MethodSheet.tsx          측정 방법과 한계 (지금 화면 지역 질문 · GenRank 원문 · 4개 동네 표)
  AnboinScreen.tsx         서버 진입점 (스냅샷 · 첫 화면/옛 동네 JSON-LD)
lib/
  anboin/types.ts, model.ts (커튼·안개·문구 순수 함수), live.ts (지도 URL·문구·상태 판정 slowNoticeText/isEmptyLive·기본 레벨), data.ts, meta.ts
  anboin/place.ts          가게 페이지 순수 빌더 — 문구·placePath·mapLinkForPlace·buildPlaceMetadata·buildPlaceJsonLd
  anboin/places.ts         가게 레지스트리 (server-only · 두 JSON → 10,184곳 · representativePlaceIds · nearbyPlaces)
  anboin/snapshot.ts       서버 스냅샷 빌더 · WebApplication+Dataset JSON-LD (server-only)
  anboin/copy.ts           스냅샷 타입·타깃/여는 순간 문구·앵커 거리 계산 (클라이언트 공용)
  anboin/keep.ts           저장/가봤어요 상태·localStorage 직렬화·상태 문구·공유 URL·클립보드 (순수 함수 · 단위 테스트)
  search/core.ts           검색 파라미터 검증 · 카카오 URL · 결과 정리 (순수 함수 · 단위 테스트)
  places/core.ts           bbox·지역 판정·실시간 응답 계산 (순수 함수 · 단위 테스트)
  places/nationwide.ts     전국 캐시 로더 (server-only · regionKindInfo)
  data/anboin-v5.json      대표 4개 동네 800m 전수 표본 (480KB · 첫 화면 스냅샷·가게 페이지·방법 모달·SEO)
  data/genrank-nationwide-ai.json  전국 70개 지역 AI 언급 가게 캐시 (644KB · 주간 워크플로가 갱신)
  links.ts                 GenRank 원문 · 카카오맵 링크
docs/screenshots/          라이브 실캡처 4장 (mobile-home · mobile-place · mobile-saved · desktop-home)
scripts/
  refresh-genrank-week.py  주간 자동 갱신(GenRank 140질문 → 좌표 이어받기/카카오 매칭 → 전국 캐시 빌드)
.github/workflows/weekly-genrank-refresh.yml  매주 월요일 09:00 KST + 수동 실행 · 변경 시 PR
```

- `/api/places`는 `sw·ne bbox`(폭 3km 이하)만 받아 카카오 `category.json`(CE7/FD6, `rect`, size 15 × page 1~3 = 최대 45곳)을 호출하고 공식 `meta.total_count`를 그대로 씁니다. 10분 메모리 캐시(200개) + `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`.
- 전국 캐시 매칭은 장소 id 우선 · 좌표 bbox 포함 여부로 화면 안 AI 언급 수를 계산합니다. `KAKAO_REST_API_KEY`는 서버 환경변수로만 읽고 출력·로그하지 않습니다.
- 카카오맵 타일은 CSS 필터로 저채도 흑백 처리해 종이 지도처럼 만들고, 먹/주홍 핀의 대비를 살립니다.
- 카카오맵 JavaScript 키(`NEXT_PUBLIC_KAKAO_MAP_KEY`)는 브라우저 공개용이며 도메인 제한을 겁니다. 서버 비밀값은 두지 않습니다.

## 데이터 갱신 (다음 주 2026-52주에 다시 만들기)

> **자동 갱신:** `.github/workflows/weekly-genrank-refresh.yml` 이 매주 월요일 09:00 KST 에 `scripts/refresh-genrank-week.py` 를 돌려 전국 캐시(`lib/data/genrank-nationwide-ai.json`)를 갱신하고 변경 시 PR 을 엽니다. 아래 수동 절차는 대표 4개 동네 반경 800m 표본까지 다시 만들 때 씁니다.

고정 4개 동네 800m 전수 표본은 `lib/data/anboin-v5.json`(480KB)으로 남아 첫 화면 스냅샷·가게 페이지·방법 모달·옛 동네 SEO 메타·OG 카드에 쓰이고, 모든 지도 화면의 실시간 대조는 `lib/data/genrank-nationwide-ai.json`(644KB) + `/api/places`(카카오 로컬 category 검색, 10분 메모리 캐시 + CDN `s-maxage=3600`)로 동작합니다. 검색은 `/api/search`(카카오 로컬 keyword + 필요시 address 1회, 같은 캐시 정책)입니다.

```bash
# 1) 전국 GenRank 2026-51주 질문 140개(70개 지역 × 카페·음식점) 1회 수집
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

## 방법과 한계 (요약 — 앱 안 “방법” 모달에 전문)

1. **GenRank 쪽**: 질문 “성수 카페 추천해 줘” 등 8개 질문의 **2026-51주 답변 6개 모델 합집합**만 셉니다(4주 누적 아님). 모델: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing.
2. **카카오 쪽**: 반경 800m 카테고리 검색 `meta.total_count`가 “총 N곳”. 지도 핀은 좌표가 확인된 곳(성수 카페 317/317, 홍대 음식점 1,867/1,879 등)이며, 지도에 그린 핀 수와 배지 숫자를 일치시켰습니다.
3. **매칭**: 공백·기호를 지운 이름의 완전일치·포함관계 + 카테고리 일치만 인정(보수적). 유사도·토큰만 맞는 곳과 카카오에서 못 찾은 곳은 K에서 제외 → **안 보임 비율은 약간 낮게(보수적으로) 추정**됩니다.
4. **영업 상태 미포함**: 카카오 로컬 응답에는 폐업 여부가 없습니다. 지도에 등록·검색되는 장소를 그대로 셉니다.
5. **구 단위 질문**: GenRank 지역 질문은 구(區)마다 하나라, “건대”를 겨냥한 광진구 질문과 군자역 800m는 겹치지 않습니다(0곳의 이유이자 발견).
6. **실시간 화면·가게 페이지의 한계**: 전국 캐시는 GenRank가 이름을 부른 5,796건 중 카카오 좌표를 확인한 4,665곳(80.5%)만 씁니다. 카카오 로컬 category 검색은 화면당 최대 45곳만 돌려주므로 핀 수와 공식 `total_count`를 함께 표기합니다. 카카오 문서의 장소 id로 캐시를 매칭하므로, 키워드 매칭에서 다른 지점으로 잡힌 소수는 화면에 안 보일 수 있습니다. 가게 페이지의 주소는 카카오 로컬 문서의 도로명 주소가 아니라 동네·시군구 표기(`서울 성동구 성수 일대 · 성수역에서 186m` 또는 `서울 강남구`)입니다. 영업 상태·폐업 여부는 반영하지 않습니다. 검색 결과는 카카오 로컬 관련도 순이며 “서면”처럼 행정구역 이름과 겹치는 상호는 지방의 읍·면이 먼저 나올 수 있습니다(“서면역”·“부산 서면”으로 찾으면 부산 서면이 나옵니다).
7. **다른 출품과의 차이**: 폐업·줄 판정이나 코스 추천이 아니라, “살아 있는 동네 대부분을 AI가 부르지 않는다”는 사실을 커튼으로 밀어 확인하는 시각화입니다.

## 크레딧

- 데이터: [GenRank.com](https://www.genrank.com) API v2 · 카카오 로컬 · 카카오맵
- 타이포: Pretendard (SIL OFL) · Gowun Batang (SIL OFL)
- 디자인 규칙 참고: heydamir/unslop `cjk.md` (CC BY 4.0)
