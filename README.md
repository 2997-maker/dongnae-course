# 동네 AI 코스 & 허수 판독기 (`dongnae-course`)

![데스크톱 화면](docs/screens/desktop.png)
![모바일 화면](docs/screens/mobile.png)

> **GenRank.com 개발 트랙 공모전 2027** 출품작 · 비공개 저장소(제출 시 공개 전환)
> 동네를 고르고 취향 칩(상황·음식·취미·무드)을 고르면, **GenRank.com AI 6곳 지수**와 **카카오 로컬/지도 실시간 데이터**로 걷기 좋은 동네 코스를 조합하고, AI 추천이 '허수'인지 판독해 주는 지도 서비스.

- 상태: **제출용 프로덕션 구현 + UI/UX 리뉴얼 + SSR·검색 노출 보강 + 사용자 피드백 4종 반영(v2) 완료** — Next.js 15 App Router + TypeScript(strict) + Ink & Cobalt UI, Vitest 15개 파일/180개 테스트, 실API 스모크·Playwright 검수 완료
- 단일 기준 문서: [`SPEC.md`](./SPEC.md) (아키텍처 · 디자인 시스템 · 데이터/보안 원칙 · 기능 · 완료 기준)
- 시각 정본: [`reference/genrank_tone_cobalt.html`](./reference/genrank_tone_cobalt.html) — **Ink & Cobalt**
- 구조 참고용 원본 프로토타입: [`reference/genrank_map_ui.html`](./reference/genrank_map_ui.html)

## 무엇을 하는가
1. **84개 지역 전체 선택** — GenRank v2 `/regions` 기준(시·도 17 + 시군구 67), **서울 → 경기도 → 인천 → 광역시 → 도** 순(시군구는 한글 가나다순)으로 정렬, 검색·최근 선택·URL 동기화, 기본값 서울 강동구(`seoul-gangdong`).
   - **동네 세분화(`subarea`)** — GenRank API는 시군구까지만 제공하므로, 각 시군구의 `aliases`(예: 성동구 → `성수·왕십리·옥수·금호`)를 `전체` + 칩으로 보여준다. 선택하면 카카오 검색어·출발 앵커가 그 동네 중심으로 옮겨가고 가까운 후보에 소프트 가산점을 준다(멀다고 버리지 않음). AI 지수 자체는 구 기준임을 `AI 지수는 성동구 기준 · 동선은 성수 중심`으로 투명하게 밝힌다.
2. **섹터별 칩 필터(각 0~2개) — GenRank 실데이터 중심 확장**
   - 상황: `혼자·데이트·친구와` (코스 구성 규칙)
   - 음식: **GenRank leaf 기반** `한식`·`중식`·`일식`·`양식·파스타`·`브런치`·`카페·디저트` + **카카오 실시간 보완** `분식`·`고기·구이`
   - 취미: **GenRank leaf 기반** `스터디카페`·`사진관`·`꽃집`·`스파·마사지`·`캠핑장`·`골프` + **카카오 실시간 보완** `LP·음반샵`·`독립서점`·`빈티지·편집샵`·`전시`
   - 무드: `조용한·레트로·힙한·산책하기 좋은` (코스 구성 규칙)
   - 칩에는 `dataSource`(`genrank` | `kakao`)가 붙어 있고, 필터 패널에 작은 범례(`● AI 지수 연동` / `○ 지도 실시간`)와 점 표시로만 구분한다.
3. **코스 자동 조합 — 2~3개 추천 플랜 + 직접 담기**
   - 추천 플랜(최대 3개, 정거장 ID 집합 기준 중복 제거): **균형 코스** · **AI 공통 중심**(공통 추천 티어·표면 수·도메인 우선) · **취향·숨은 조합**(균형 코스와 겹치지 않는 숨은 후보·취미 우선). 플랜 탭을 바꾸면 지도 핀·경로·도보 시간·목록이 함께 바뀐다.
   - **직접 담기**: 후보를 `음식·카페·디저트·취미·활동·산책·공간` 그룹으로 보여주고 `+ 담기 / 담김`으로 고르면, 클라이언트에서 `bestRoute`로 동선·도보 시간을 실시간 계산한다.
   - **후보 범위 토글**(`전체 후보` / `AI 공통만`)로 합의된 후보만 보거나 전체를 볼 수 있다.
4. **3단계 신뢰 분류(투명한 설명)** — `common`(AI 공통 추천: AI 표면 3곳 이상, 또는 2곳+도메인 2개+2주 이상+지도 일치) · `hidden`(취향·숨은 후보: 1~2곳이라도 인용·지도 근거가 있는 경우) · `limited`(근거 부족: 지도 미확인, 또는 AI 1곳·인용 0·1주 이하). 점수(`trustScore`)·감점 사유·면책 문구는 그대로 두어 검증 가능성을 유지하고, `근거 부족` 후보는 숨기지 않고 `근거 부족 (N)` 탭과 담기 목록에 이유와 함께 표시한다.
5. **AI 6곳 비교 드로어** — 표면별 언급·순위·인용 수·답변 발췌·인용 출처 링크·4주 셀(언급/순위) 시각화, 카카오 실시간 확인 정보.
6. **검색 노출(SSR)** — `/`와 `/r/{slug}`(84개 지역 전용 URL)는 서버에서 `getRegions()`·`getCourse()`·`health`를 조회해 첫 HTML에 실제 코스·장소명·`출처: GenRank.com` 링크·측정 주를 담는다. 지역별 `generateMetadata`(title·description·`og:image`·Twitter 카드), `/api/og` 공유 이미지(1200×630, Ink & Cobalt), `/robots.txt`, `/sitemap.xml`(홈 + 84개 지역), 레이아웃 `openGraph`/`twitter`/`robots` 메타데이터 포함. 환경변수가 없으면 예외 없이 설정 안내 UI로 대체한다.
7. **출처 연결** — `출처: GenRank.com`·`GenRank.com 지역 지수`·장소별 GenRank 페이지 링크(`/ko-kr/r`, `/ko-kr/c/{leaf}/r/{regionSlug}`, `/ko-kr/e/{entityId}`)와 ISO 측정 주(`2026-51 주 측정`)를 패널 푸터·모바일 시트 푸터·드로어에 표시한다.

## GenRank.com API v2 사용 경로
| 경로 | 용도 | 호출 위치 | 서버 캐시 |
| --- | --- | --- | --- |
| `/api/v2/regions?language=ko` | 84개 지역 + leaf 카탈로그 | `lib/genrank/service.ts` `getRegions()` · `/api/genrank/regions` · 서버 SSR | 24h |
| `/api/v2/models?language=ko&scope=regional` | 지역 지수 패널(6개 AI 모델) | `getModels()` · `/api/genrank/models` | 1h |
| `/api/v2/questions/{leafKey}--{regionSlug}/results?language=ko` | 지역·질문별 결과(언급·인용·4주 셀) | `getQuestionResult()` · `/api/genrank/questions/.../results` · 코스 오케스트레이션 | 6h(새 완료 주 감지 시 무효화) |
| `/api/v2/runs?language=ko&scope=regional` | 주간 배치 상태 — 최신 완료 주(`week_start`/`completed_at`) 감지 | `getRuns()` · `/api/genrank/runs` · `getCourse()` 시작 시 | 60s |

- 공통: `Authorization: Bearer $GENRANK_API_KEY`, `language=ko`, ETag/304 재검증, single-flight, 화이트리스트 프록시(`/api/genrank/[...path]`). 화면에는 `출처: GenRank.com` 텍스트와 `마지막 갱신` 시각, 측정 주(`week_start`→ISO 주), GenRank.com 공개 페이지 링크를 항상 표시한다.
- 새 주 측정 시 캐시 갱신: `/runs`(60초 TTL)에서 이전과 다른 새 완료 주가 보이면 `invalidateQuestionsCache()`가 `questions/*` 캐시와 진행 중 요청을 비우고, 같은 요청에서 새 주 결과를 다시 읽는다.

## 디자인 톤 — Ink & Cobalt
| 토큰 | 값 | 용도 |
| --- | --- | --- |
| Ink | `#18181B` | 주 액션(잉크 차콜) 버튼, 선택 핀 |
| Cobalt | `#2563EB` | 포커스 링, 선택 칩, 핀, 경로선 |
| Emerald | `#059669` | AI 검증 뱃지·신뢰 바 |
| Map base | `#F4F5F7` | 쿨 뉴트럴 지도 바탕 |

- 390px 모바일: 전체 화면 지도(상단 약 70% 확보) + 슬림 플로팅 바(지역 선택 · `취향` 필터 · 다시 짜기) + 선택 칩 1줄 + `취향 고르기` 바텀시트 + 드래그 바텀시트(30%/48%/88%) + 바텀시트형 드로어. 지도에는 숫자 마커와 출발지 점만, 말풍선은 선택한 1곳만 표시.
- 1440px 데스크톱: 전체 화면 지도 + 좌측 사이드 패널(408px, 접이식 취향 필터 요약 바 + 타임라인 코스 목록 + `(i)` 안내) + 우측 드로어(420px). `fitBounds`는 패널·상단 바·시트에 가리는 영역을 padding으로 비켜 핀을 가시 영역 중앙에 배치.
- 전형적인 AI 대시보드(보라 그라데이션·카드 그리드·알약 남발) 배제. 상세 토큰은 `SPEC.md` §3, 실제 적용은 `app/globals.css`.
- 검수 스크린샷: [`docs/screens/desktop.png`](./docs/screens/desktop.png) · [`docs/screens/mobile.png`](./docs/screens/mobile.png)

## 실행법
```bash
npm ci                 # 의존성 설치 (package-lock.json 커밋됨)
cp .env.example .env.local   # 아래 환경변수 값을 채운다 (값은 절대 커밋 금지)
npm run dev            # http://localhost:3000
```
프로덕션 빌드/실행:
```bash
npm run build && npm run start
```
- **환경변수가 하나도 없어도** `npm run build`·`npm run lint`·`npm run typecheck`·`npm test`는 통과한다(빌드 타임 외부 호출 없음, 모든 API Route `force-dynamic`). 키가 없으면 화면은 가짜 데이터 대신 `GENRANK_API_KEY / KAKAO_REST_API_KEY` 설정 안내(개발자 체크리스트)를 보여준다.
- 실제 키로만 동작하는 스모크: `npm run smoke` (상태·건수·지연·쿼터 잔여만 출력, 키·원문·카카오 문서 내용은 출력하지 않음).

## 환경변수 (`.env.example` 참고 — 값은 절대 커밋하지 않는다)
| 이름 | 위치 | 설명 |
| --- | --- | --- |
| `GENRANK_API_KEY` | 서버 전용 | GenRank.com API v2 키 (`Authorization: Bearer`). 서버 모듈/API Route에서만 호출. `NEXT_PUBLIC_` 접두사 금지. |
| `KAKAO_REST_API_KEY` | 서버 전용 | 카카오 디벨로퍼스 REST API 키 (`Authorization: KakaoAK`). 로컬 검색 실시간 호출 전용, 저장·캐시·로그 금지. |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 브라우저(JS SDK) | 카카오맵 JavaScript 키. 비어 있거나 SDK 로드 실패(도메인 미등록·오프라인) 시 자동으로 **간이 벡터(SVG) 지도** fallback으로 동작. |
| `GENRANK_API_BASE` | 선택 | 기본 `https://www.genrank.com/api/v2` |
| `NEXT_PUBLIC_SITE_URL` | 선택(공개) | canonical·`og:image` 절대 URL·`robots.txt`·`sitemap.xml`의 오리진. 미설정 시 `VERCEL_URL` → `http://localhost:3000` 순으로 대체. |

- 카카오 디벨로퍼스 앱 `동네 AI 코스`(앱 ID `1704618`)에 카카오맵 API가 활성화되어 있고, JavaScript SDK 허용 도메인에 `http://localhost:3000`, `http://127.0.0.1:3000`이 등록되어 있다. **배포 시 배포 도메인을 허용 도메인에 추가해야 한다.**
- 로컬 실행: `.env.local`에 키를 주입하고 `npm run dev` (키가 없어도 빌드·테스트는 통과).

## 저장소 구성
```text
app/
  layout.tsx  page.tsx  globals.css  error.tsx        # 루트 레이아웃(메타·OG·robots)·SSR 홈·Ink & Cobalt 토큰·에러 경계
  r/[region]/page.tsx                                 # 84개 지역 전용 URL — SSR 코스 + 지역별 generateMetadata
  robots.ts  sitemap.ts                               # robots.txt(Allow /, Sitemap) · sitemap.xml(홈 + 84개 /r/{slug})
  api/health/route.ts                                 # 키 설정 여부(boolean) + 쿼터 상태
  api/genrank/regions/route.ts                        # 84개 지역 + leaf 카탈로그 (서버 캐시 24h)
  api/genrank/[...path]/route.ts                      # GenRank v2 화이트리스트 프록시 (GET, language=ko 강제, 캐시·쿼터 가드)
  api/places/search/route.ts                          # 카카오 로컬 실시간 검색 (Cache-Control: no-store)
  api/course/route.ts                                 # 코스 조합 오케스트레이션 (GenRank + Kakao, no-store)
  api/og/route.tsx                                    # 공유 이미지 1200×630 (next/og ImageResponse, Pretendard 서브셋 번들)
components/
  AppShell.tsx  MapCanvas.tsx  CoursePanel.tsx  SummaryTabs.tsx  CourseList.tsx  PlaceCard.tsx
  PlaceDrawer.tsx  AiMatrix.tsx  FilterChips.tsx  FilterSheet.tsx  AttributionFoot.tsx  RegionPicker.tsx  SubareaChips.tsx
  Sheet.tsx  States.tsx  HypeBadge.tsx  Icons.tsx
lib/
  types.ts  format.ts  placeText.ts  links.ts  site.ts  regionsSnapshot.ts  config.ts ('server-only')  client/api.ts
  health.ts ('server-only')  server/initialPageState.ts  server/regionMeta.ts
  genrank/   slug.ts  allowlist.ts  schema.ts  cache.ts  quota.ts  client.ts  service.ts  runs.ts
  places/    kakaoSchemas.ts  kakaoLocal.ts  matching.ts
  course/    sectors.ts  geo.ts  scoring.ts  engine.ts  orchestrator.ts  regions.ts  view.ts
  map/       types.ts  insets.ts  kakaoProvider.ts  svgProvider.ts  index.ts
  api/http.ts
scripts/smoke.mjs                                      # 실API 스모크 (키가 있을 때만 실행)
tests/  fixtures/                                      # Vitest 15개 파일 180개 테스트 + 실제 응답 형태의 픽스처(가상 데이터)
docs/screens/                                          # Playwright 검수 스크린샷 (1440×900 · 390×844)
reference/  SPEC.md  CLAUDE.md  AGENTS.md  .env.example  .gitignore
```

### 데이터 흐름
- **GenRank v2** — `regions`(24h) · `questions/{leaf}--{region}/results`(6h) · `runs`(60s)를 서버 메모리 캐시(TTL + ETag/304 재검증 + single-flight)로만 사용하고, 응답 헤더의 쿼터(`X-Quota-*`)를 추적해 한도 근접/소진 시 캐시 결과 + 마지막 갱신 시각을 보여준다. 429는 `Retry-After`/`retry_at`을 존중하고 즉시 재시도하지 않는다.
- **카카오 로컬** — 요청마다 실시간 호출(`cache:'no-store'`), 응답을 DB·파일·캐시·localStorage·로그에 저장하지 않는다. `/api/places/*`·`/api/course` 응답은 `Cache-Control: no-store`. 별점·리뷰 수는 카카오 로컬 API가 제공하지 않으므로 만들지도 표시하지도 않는다.
- **허수 판독 점수** — `lib/course/scoring.ts`의 공개 가중치(표면 편중 30 · 출처 빈곤 25 · 단일 출처 유형 15 · 4주 유지력 20 · 지도 확인 20 · 순위 변동 10)로 0~100 위험 점수를 계산하고, 입력이 없는 신호는 가중치를 재분배한다. `trustScore = 100 − riskScore`에 더해 `tier`(`common`/`hidden`/`limited`)를 함께 돌려주어 화면은 3단계 라벨(`AI 공통 추천`·`취향·숨은 후보`·`근거 부족`)로 표현한다.
- **코스 조합 엔진** — `lib/course/engine.ts` 순수 함수. 칩별 필수 슬롯(음식·취미·산책), 상황별 정거장 수(혼자 2~3 · 데이트/친구와 3~4 · 기본 3), 중복 제거, `근거 부족` 후보는 뒤로 미루되 유일한 선택지이면 버리지 않음, seed 결정론, 전수/2-opt 동선 최적화, 도보 시간(직선거리 × 1.25 ÷ 75m/분) 추정. `buildCoursePlans()`가 균형/공통/숨은 플랜을 만들어 `plans`에 담고, `subarea`가 있으면 앵커 근접도(+30/1.5km 이내)를 소프트 가산한다. `/api/course`는 `region`·`subarea`·`situation`·`food`·`hobby`·`mood`·`seed` 쿼리를 받는다(GenRank leaf 조회는 요청당 최대 4개).

## 데이터 출처 및 원칙
- **GenRank.com API v2** — `https://www.genrank.com/api/v2` (한국 지수, `language=ko`). 화면 표시 시 **`출처: GenRank.com`** 링크(공개 페이지 `/ko-kr/r`, `/ko-kr/c/{leaf}/r/{regionSlug}`, `/ko-kr/e/{entityId}`)와 **측정 주**(`week_start`→ISO 주), **마지막 갱신 시각**을 패널 푸터·모바일 시트 푸터·드로어에 항상 노출한다.
- **카카오 로컬 API · 카카오맵 JS SDK** — 카카오 디벨로퍼스 약관에 따라 **로컬 API 응답(좌표·상호·ID)은 저장·캐싱하지 않고 실시간 호출만** 사용한다. REST 키는 서버에서만 사용한다.
- 실제 응답에 없는 값(별점·리뷰 수 등)은 표시하지 않는다. 런타임 코드·컴포넌트에 예시 가게·순위를 하드코딩하지 않으며, 테스트 픽스처는 `tests/fixtures/`에만 둔다.

## 검증 (DoD §5 대응)
```bash
npm ci
npm run lint
npm run typecheck        # npx tsc --noEmit
npm test                 # Vitest 15개 파일 / 180개 테스트
env -u GENRANK_API_KEY -u KAKAO_REST_API_KEY -u NEXT_PUBLIC_KAKAO_MAP_KEY npm run build   # 환경변수 없이 통과
npm run smoke            # (키가 있을 때만) GenRank regions/models/question/runs + 카카오 keyword 실호출
```
- 커버 범위: 코스 엔진(칩 반영·상황별 2/3/4곳·중복 제거·결정론 seed·도보 추정·동선 최적화·허수 제한), 허수 점수(신호별 가점·경계 75/50·결측 재분배·근거 문자열), GenRank 슬러그/화이트리스트/쿼터/Retry-After/ETag 304 캐시/single-flight, 카카오 로컬 래퍼(파싱·no-store·1회 재시도·캐시 없음·이름 매칭 오매칭 거부), API Route(키 미설정·잘못된 쿼리·비밀값 비노출·no-store·attribution), 컴포넌트(칩 0~2 선택, 로딩/에러/빈 상태, 출처 링크·측정 주, 서비스 한 줄 안내, 드로어 role/ESC/포커스/GenRank 링크), SSR 첫 HTML(실데이터·`출처: GenRank.com` 링크·측정 주·태그라인·스켈레톤 없음, env 없음 시 설정 안내), `/r/[region]` `generateMetadata`(title·description·OG·Twitter·noindex), `/api/og` PNG, `robots.txt`·`sitemap.xml`(홈 + 84개 + env 없이도 통과), 새 주 감지 캐시 무효화(`invalidateQuestionsCache`·`syncCompletedWeek`·`/runs`→`questions/*` 재조회).
- 실환경 검수(2026-12-22 v2): Playwright로 데스크톱 1440×900 · 모바일 390×844에서 `seoul-seongdong` + `subarea=성수` 화면을 검수했다 — 동네 칩(전체·성수·왕십리·옥수·금호)과 `AI 지수는 성동구 기준 · 동선은 성수 중심` 안내, 추천 플랜 탭 3종(균형 코스·AI 공통 중심·취향·숨은 조합) 전환, 확장된 취향 필터(25개 칩 + `● AI 지수 연동 / ○ 지도 실시간` 범례), `직접 담기`에서 2곳을 담았을 때 동선·도보 시간(18분 · 1087m)이 실시간 계산되는 흐름, `근거 부족 (10)` 탭 목록을 확인했다. 콘솔 에러 0건 · 페이지 에러 0건 · 실패 요청 0건. 최신 스크린샷: `downloads/dongnae-course-v2-desktop.png`, `dongnae-course-v2-filters.png`, `dongnae-course-v2-builder.png`, `dongnae-course-v2-mobile.png`.
- 비밀값 점검: `grep -rn "GENRANK_API_KEY\|KAKAO_REST_API_KEY\|KAKAO_JS_KEY" app components lib` 결과가 서버 모듈/라우트(`lib/config.ts`, API Route)에만 존재하며 클라이언트 번들에 유입되지 않는다.

## 공모전 제출 체크리스트 (GenRank.com 개발 트랙 2027 · 마감 2027-01-11 23:59 KST)
- [x] GenRank API v2 실연동 (서버 화이트리스트 프록시 경유, 실호출 확인)
- [x] 화면 내 `출처: GenRank.com` 링크 표기 + 측정 주 + 마지막 갱신 시각
- [x] SSR 첫 HTML 실데이터 + 84개 지역 전용 URL(`/r/{slug}`) + 지역별 메타데이터 + `og:image` + `robots.txt` + `sitemap.xml`
- [x] 새 주 측정 시 `questions/*` 캐시 자동 무효화(`/runs` 60초 TTL 감지)
- [x] API 키가 저장소·커밋·클라이언트 번들에 없음 (`.env*` gitignore, 서버 전용 모듈)
- [x] 카카오 로컬 실시간 호출 전용(저장/캐시 없음), 응답 `Cache-Control: no-store`
- [x] 84개 지역 선택기 · 섹터 칩(0~2) · 코스 조합 · 허수 판독 · AI 6곳 비교 드로어
- [ ] 공개 배포 URL (로그아웃 상태에서 핵심 기능 동작) — 배포 시 `GENRANK_API_KEY`·`KAKAO_REST_API_KEY`·`NEXT_PUBLIC_KAKAO_MAP_KEY` 환경변수 설정 필요
- [ ] 배포 도메인을 카카오 JavaScript SDK 허용 도메인에 추가 (`동네 AI 코스`, 앱 ID 1704618)
- [ ] GitHub 공개 커밋 주소 (저장소 공개 전환 후)
- [ ] 공개 시연 영상 URL

## 알려진 한계
- 실제 키가 주입된 상태의 라이브 검수만 로컬에서 수행했다. 배포 환경(도메인·환경변수) 검증은 배포 후 필요하다(`NEXT_PUBLIC_SITE_URL`을 배포 오리진으로 설정해야 canonical·`og:image`·`sitemap.xml` URL이 맞게 나온다).
- SSR 첫 HTML은 하이드레이션용 코스 데이터(후보 70여 곳의 AI 매트릭스 포함)를 함께 실어 약 0.55~0.85MB다. 크롤러·링크 미리보기에는 필요한 데이터가 모두 있지만, 트래픽 최적화 시 후보 요약을 줄이는 튜닝 여지가 있다.
- `/api/og`는 한국어 렌더링을 위해 Pretendard 서브셋(지역명 84개 + 고정 문구 글리프, 약 23KB×2)을 번들한다. 완전히 새로운 문구를 이미지에 추가하려면 서브셋을 다시 만들어야 한다.
- `lib/regionsSnapshot.ts`는 2026-12-21 GenRank `/regions` 응답에서 뽑은 84개 지역 메타 스냅샷이며, API 키 없이 빌드·테스트할 때의 `sitemap.xml`·지역 메타데이터·OG 폴백으로만 쓰인다(런타임 지역 목록·코스 데이터는 항상 API에서 조회).
- 서버 캐시·쿼터 추적은 프로세스 메모리 기준이다(서버리스 다중 인스턴스에서는 인스턴스별로 집계). 호스팅 KV로 옮기면 전역 집계가 가능하다.
- 도보 시간은 직선거리 기반 추정치이며 실제 길찾기(카카오내비 등)가 아니다.
- 카카오맵 JS SDK 경로선은 SDK의 `Polyline` 대신 지도 투영(projection)과 동기화된 자체 SVG 레이어로 그린다(코발트 점선·흰 casing 표현 및 SDK 내부 NaN path 콘솔 오류 회피).
- 카카오 로컬 API가 별점·리뷰 수를 제공하지 않으므로 리뷰 기반 지표는 의도적으로 표시하지 않는다.

## 로드맵 (확장 포인트)
- URL 기반 코스 공유 · 커스텀 스팟 추가 · 상세 AI 인용 출처 리포트 · 주간 변동 브리핑 — `SPEC.md` §6.
- 새 섹터 칩은 `lib/course/sectors.ts`, 새 지도 제공자는 `lib/map/index.ts` 레지스트리에 등록만 하면 확장된다.

---
*초기 스캐폴딩과 `SPEC.md`는 피클(황인성 님의 개인 AI 비서)이 작성했고, 1차 프로덕션 구현은 Codex CLI(백엔드 코어) + 피클 서브에이전트(API 라우트·UI·검증)가 `SPEC.md` 기준으로 완성했다.*
