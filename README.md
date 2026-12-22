# 나간김에 (`dongnae-course`)

![데스크톱 화면](docs/screens/desktop.png)
![모바일 화면](docs/screens/mobile.png)

> **GenRank.com 개발 트랙 공모전 2027** 출품작 · 비공개 저장소(제출 시 공개 전환)
> **「나간김에」 — 나간 김에 다 끝내는 15분 도보 동네 코스.**
> 마음먹고 나간 김에, 도보 15분 안에서 밥·볼일·관리·취미를 한 번에 뽑는 지도 서비스. GenRank.com AI 지수와 카카오 지도 실시간 정보를 결합한다.
>
> - 상태: **v3 개편 완료** — 전수 감사에서 나온 버그 14건(G1~G14) 수정 · 앵커 우선 + 하이브리드 800m 도보 반경 엔진 · 「오늘 뭐 하러 나가세요?」 목적 프리셋 · `카카오맵 길찾기` 링크. Next.js 15 App Router + TypeScript(strict) + Ink & Cobalt UI, Vitest 17개 파일/205개 테스트.
> - 저장소 슬러그(`dongnae-course`)와 배포 주소 `https://dongnae-course.vercel.app`는 그대로 유지한다.
> - 시각 정본: `reference/genrank_tone_cobalt.html` — **Ink & Cobalt**
> - 아키텍처·데이터/보안 원칙: [`SPEC.md`](./SPEC.md) (v3 변경은 `SPEC.md` 상단 v3 주석과 README 참고)

## 무엇을 하는가

1. **84개 지역 전체 선택** — GenRank v2 `/regions` 기준(시·도 17 + 시군구 67), 서울 → 경기도 → 인천 → 광역시 → 도 순(시군구는 한글 가나다순), 검색·최근 선택·URL 동기화, 기본값 서울 강동구(`seoul-gangdong`).
   - 시군구 자식이 없는 **제주특별자치도 · 세종특별자치시 · 울산광역시**도 선택기에서 검색·선택할 수 있다(G10).
   - **동네 세분화(`subarea`)** — 각 시군구의 `aliases`(예: 성동구 → `성수·왕십리·옥수·금호`)를 `전체` + 칩으로 보여준다. 중복 별칭은 정리한다(건대/건대입구 → 건대, 가산/가산디지털단지 → 가산, 일산/일산동구 → 일산 — G12).
2. **「오늘 뭐 하러 나가세요?」 목적 프리셋 (1탭)** — 4개의 짧은 버튼이 취향·GenRank leaf·카카오 검색을 한 번에 묶는다.
   - `먹고 쉬기` (밥 + 카페 · `places-dining`·`places-cafes`)
   - `취향·문화` (LP·서점·빈티지·전시·스터디)
   - `꾸미기·볼일` (헤어·네일·스파·마사지·꽃집·사진관·헬스·요가 · `services-beauty-*`·`services-fitness-*`·`services-events-*`)
   - `바람 쐬기` (공원 산책 · 캠핑 · 사진 · 카페, 공원 1곳 필수 포함)
   - URL `?purpose=eat|culture|care|walk`로 공유된다. 목적에 맞는 후보가 메인 앵커가 되고 코스 정렬에서 우선한다.
3. **정규화 앵커 + 하이브리드 800m 도보 반경 엔진 (v3 핵심)**
   - **기준 앵커 정규화(G1·G6·G14)** — 시군구는 `{상위 시·도} {구·시}청`으로 부모 문맥을 붙여 찾고(대전·광주 `서구` → 각 지역 `서구청`, `부산광역시 서구청` 거부), `예정`/`완공예정`/`신청사` 청사 POI는 제외한다(`청주시청 (2029년 예정)` → `청주시청 임시청사`). 동네 앵커는 ① `{상위} {구} {동네}역`(카카오 지하철역 `SW8`) → ② `{구} {동네}동 주민센터/행정복지센터` → ③ `{상위} {구} {동네}`의 순서로 찾고, 다이소·주유소·충전소·보드게임·카지노·영화관·연못·한강·거리/상점가·카페·음식점·아파트·호텔·자연지형은 앵커에서 엄격히 걸러낸다. 주소가 해당 구와 다르면 거부한다.
   - **지역 범위 검증 + 동명 가게 거리 가드(G2)** — AI 후보는 `가게이름 {상위 시·도} {구·시}`로 카카오에 확인하고, 앵커에서 5km(광역시·자치구)/8km(일반 시·군)를 넘거나 주소가 지역과 다르면 타 지역 동명 가게로 보고 버린다(`고양 화정 → 전남광주 토담골 271km` 차단).
   - **메인 앵커 스톱 1곳 + 800m 채우기(G5)** — 반경 800m 안에서 가장 신뢰도 높은 **AI 추천**(`common` → `hidden`) 1곳을 메인 앵커 스톱으로 잡고, 남는 정거장은 메인에서 800m 안에서 채운다(3곳이 안 차면 1200m까지 소프트 확장). **우선순위 1 = 위치가 있는 AI 추천**, **우선순위 2 = 위치가 있는 카카오 실시간**(빈 슬롯을 채울 때만). 좌표 없는 AI 후보는 지도 코스에서 위치 있는 후보를 절대 앞지르며, `직접 담기`/드로어에서 `지도 미검증`·`지도 미확인`으로 확인할 수 있다. 총 도보 시간 15~20분 안의 촘촘한 클러스터를 선호한다.
   - **동네 실시간 보강(G3)** — 동네(`subarea`)가 선택됐거나 앵커 1.2km 안에 위치가 있는 AI 후보가 3곳 미만이면, 앵커 반경 800m의 카카오 `FD6`(음식점)·`CE7`(카페) — 부족하면 `{동네} 맛집` 키워드 — 를 실시간으로 받아 **`이 동네 실시간`** 배지(출처 `카카오` 그대로)로만 표시한다. AI 추천을 카카오 실시간처럼 꾸미지 않는다. 보강 시 `광진구 AI 추천은 상권에 집중돼 있어 군자 반경 내 지도 실시간 장소를 함께 묶었어요` 같은 1줄 안내를 함께 보여준다.
   - **카카오맵 길찾기** — 위치가 있는 각 정거장/이동 구간에 `https://map.kakao.com/link/to/{이름},{위도},{경도}` 외부 링크를 단다. 도보 시간은 직선거리 × 1.25 ÷ 75m/분 추정치다.
4. **섹터별 칩 필터(각 0~2개) — GenRank 실데이터 중심 확장**
   - 상황: `혼자·데이트·친구와` (정거장 수 규칙)
   - 음식: GenRank leaf 기반 `한식`·`중식`·`일식`·`양식·파스타`·`브런치`·`카페·디저트` + 카카오 실시간 보완 `분식`·`고기·구이`
   - 취미·볼일: GenRank leaf 기반 `스터디카페`·`사진관`·`꽃집`·`스파·마사지`·**`헤어`(`services-beauty-hair`)**·**`네일`(`services-beauty-nails`)**·**`헬스·요가`(`services-fitness-gyms`·`services-fitness-yoga`)**·`캠핑장`·`골프` + 카카오 실시간 보완 `LP·음반샵`·`독립서점`·`빈티지·편집샵`·`전시`
   - 무드: `조용한·레트로·힙한·산책하기 좋은` — 산책 칩은 **카카오 카테고리 공원/산책로/둘레길/수변/숲/하천/관광명소**만 인정하고 음식점·카페·술집·바베큐·식당은 제외한다(`광장` 부분 문자열 매칭 제거 — G8).
   - 칩에는 `dataSource`(`genrank` | `kakao`)가 붙어 있고, 필터 패널의 작은 범례(`● AI 지수 연동` / `○ 지도 실시간`)로만 구분한다.
5. **코스 자동 조합 — 2~3개 추천 플랜 + 직접 담기**
   - 추천 플랜: **균형 코스** · **AI 공통 중심** · **취향·숨은 조합**. 플랜 탭을 바꾸면 지도 핀·경로·도보 시간·목록이 함께 바뀐다.
   - **직접 담기**: 후보를 `음식·카페·디저트·취미·활동·산책·공간` 그룹으로 보여주고 `+ 담기`로 고르면 클라이언트에서 `bestRoute`로 동선·도보 시간을 실시간 계산한다. **후보 범위 토글**(`전체 후보` / `AI 공통만`)로 합의된 후보만 볼 수 있다.
6. **투명한 3단계 신뢰 분류** — `common`(AI 공통 추천: AI 표면 3곳 이상, 또는 2곳+도메인 2개+2주 이상+지도 일치) · `hidden`(취향·숨은 후보) · `limited`(근거 부족: 지도 미확인, 또는 AI 1곳·인용 0·1주 이하). 점수·감점 사유·면책 문구는 검증 가능성을 위해 유지하고, `근거 부족` 후보는 `근거 부족 (N)` 탭에 이유와 함께 표시한다. **검증 예산으로 카카오 확인을 하지 못한 후보는 `지도 미검증`으로 구분**하고, 검증하지 않은 후보가 점수에서 이득을 보지 않도록 지도 가중치를 정규화 분모에 남긴다(G7). GenRank 429(`GENRANK_SKIPPED`)도 조용히 넘기지 않고 차분한 안내와 함께 지도 실시간 후보 중심으로 코스를 채운다(G11).
7. **AI 6곳 비교 드로어** — 표면별 언급·순위·인용 수·답변 발췌·인용 출처 링크·4주 셀 시각화, 카카오 실시간 확인 정보, `카카오맵 길찾기`.
8. **검색 노출(SSR)** — `/`와 `/r/{slug}`(84개 지역 전용 URL)는 서버에서 `getRegions()`·`getCourse()`·`health`를 조회해 첫 HTML에 실제 코스·장소명·`출처: GenRank.com` 링크·측정 주를 담는다. 지역별 `generateMetadata`, `/api/og` 공유 이미지(1200×630, Ink & Cobalt, 새 브랜드 문구 글리프로 서브셋 재생성), `/robots.txt`, `/sitemap.xml`(홈 + 84개 지역), 레이아웃 메타데이터 포함.
9. **출처 연결** — `출처: GenRank.com`·`GenRank.com 지역 지수`·장소별 GenRank 페이지 링크(`/ko-kr/r`, `/ko-kr/c/{leaf}/r/{regionSlug}`, `/ko-kr/e/{entityId}`)와 ISO 측정 주(`2026-51 주 측정`)를 패널 푸터·모바일 시트 푸터·드로어에 항상 표시한다.

## GenRank.com API v2 사용 경로
| 경로 | 용도 | 호출 위치 | 서버 캐시 |
| --- | --- | --- | --- |
| `/api/v2/regions?language=ko` | 84개 지역 + leaf 카탈로그 | `lib/genrank/service.ts` `getRegions()` · `/api/genrank/regions` · 서버 SSR | 24h |
| `/api/v2/models?language=ko&scope=regional` | 지역 지수 패널(6개 AI 모델) | `getModels()` · `/api/genrank/models` | 1h |
| `/api/v2/questions/{leafKey}--{regionSlug}/results?language=ko` | 지역·질문별 결과 | `getQuestionResult()` · `/api/genrank/questions/.../results` · 코스 오케스트레이션 | 6h(새 완료 주 감지 시 무효화) |
| `/api/v2/runs?language=ko&scope=regional` | 주간 배치 상태 — 최신 완료 주 감지 | `getRuns()` · `getCourse()` 시작 시 | 60s |

- 공통: `Authorization: Bearer $GENRANK_API_KEY`, `language=ko`, ETag/304 재검증, single-flight, 화이트리스트 프록시(`/api/genrank/[...path]`). 화면에는 `출처: GenRank.com`과 `마지막 갱신` 시각, 측정 주, GenRank.com 공개 링크를 항상 표시한다.
- 요청당 GenRank leaf 조회는 최대 4개(`MAX_LEAF_FETCHES`)로 제한한다. 목적 프리셋도 지역이 가진 leaf 중 앞의 4개까지만 조회한다.
- 카카오 로컬 호출은 요청당 최대 32회(`MAX_KAKAO_ATTEMPTS`) 예산 안에서 앵커 → AI 검증 → 동네 실시간 보강 → 칩/목적 검색 순으로 배분한다.

## 디자인 톤 — Ink & Cobalt
| 토큰 | 값 | 용도 |
| --- | --- | --- |
| Ink | `#18181B` | 주 액션 버튼, 선택 핀 |
| Cobalt | `#2563EB` | 포커스 링, 선택 칩, 핀, 경로선, 목적 프리셋 활성 |
| Emerald | `#059669` | AI 검증 메타 |
| Map base | `#F4F5F7` | 쿨 뉴트럴 지도 바탕 |

- 1440px 데스크톱: 전체 화면 지도 + 좌측 사이드 패널(408px: 지역 선택 · 동네 칩 · `오늘 뭐 하러 나가세요?` 목적 바 · 접이식 취향 필터 · 플랜 탭 · 타임라인 코스 · `카카오맵 길찾기`) + 우측 드로어(420px).
- 390px 모바일: 전체 화면 지도 + 슬림 플로팅 바(지역 선택 · `취향` 필터 · 다시 짜기) + 동네 칩 · 목적 프리셋 가로 스크롤 + 드래그 바텀시트 + 바텀시트형 드로어.
- 전형적인 AI 대시보드(보라 그라데이션·카드 그리드·알약 남발) 배제.

## 실행법
```bash
npm ci                 # 의존성 설치 (package-lock.json 커밋됨)
cp .env.example .env.local   # 환경변수 값을 채운다 (값은 절대 커밋 금지)
npm run dev            # http://localhost:3000
```
프로덕션 빌드/실행:
```bash
npm run build && npm run start
```
- **환경변수가 하나도 없어도** `npm run build`·`npm run lint`·`npm run typecheck`·`npm test`는 통과한다(빌드 타임 외부 호출 없음, 모든 API Route `force-dynamic`). 키가 없으면 설정 안내 UI를 보여준다.
- 실제 키로만 동작하는 스모크: `npm run smoke` (상태·건수·지연·쿼터 잔여만 출력, 키·원문·카카오 문서 내용은 출력하지 않음).

## 환경변수 (`.env.example` 참고 — 값은 절대 커밋하지 않는다)
| 이름 | 위치 | 설명 |
| --- | --- | --- |
| `GENRANK_API_KEY` | 서버 전용 | GenRank.com API v2 키 (`Authorization: Bearer`). `NEXT_PUBLIC_` 접두사 금지. |
| `KAKAO_REST_API_KEY` | 서버 전용 | 카카오 디벨로퍼스 REST API 키 (`Authorization: KakaoAK`). 로컬 검색 실시간 호출 전용, 저장·캐시·로그 금지. |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 브라우저(JS SDK) | 카카오맵 JavaScript 키. 비어 있거나 SDK 로드 실패 시 자동으로 간이 벡터(SVG) 지도 fallback. |
| `GENRANK_API_BASE` | 선택 | 기본 `https://www.genrank.com/api/v2` |
| `NEXT_PUBLIC_SITE_URL` | 선택(공개) | canonical·`og:image`·`robots.txt`·`sitemap.xml` 오리진. 미설정 시 `VERCEL_URL` → `http://localhost:3000`. |

- 카카오 디벨로퍼스 앱(앱 ID `1704618`, 앱 이름은 초기 등록명 그대로)에 카카오맵 API가 활성화되어 있고, JavaScript SDK 허용 도메인에 로컬·배포 도메인이 등록되어 있어야 한다.

## 저장소 구성
```text
app/
  layout.tsx  page.tsx  globals.css  error.tsx        # 루트 레이아웃(메타·OG)·SSR 홈·Ink & Cobalt 토큰·에러 경계
  r/[region]/page.tsx                                 # 84개 지역 전용 URL — SSR 코스 + 지역별 generateMetadata
  robots.ts  sitemap.ts                               # robots.txt · sitemap.xml(홈 + 84개 /r/{slug})
  api/health/route.ts · api/course/route.ts · api/places/search/route.ts
  api/genrank/regions/route.ts · api/genrank/[...path]/route.ts
  api/og/route.tsx                                    # 공유 이미지 1200×630 (Pretendard 서브셋 번들)
components/
  AppShell.tsx  MapCanvas.tsx  CoursePanel.tsx  PurposeBar.tsx  SummaryTabs.tsx  CourseList.tsx  PlaceCard.tsx
  PlaceDrawer.tsx  AiMatrix.tsx  FilterChips.tsx  FilterSheet.tsx  AttributionFoot.tsx  RegionPicker.tsx  SubareaChips.tsx
  Sheet.tsx  States.tsx  HypeBadge.tsx  Icons.tsx
lib/
  types.ts  format.ts  placeText.ts  links.ts  site.ts  regionsSnapshot.ts  config.ts ('server-only')  client/api.ts
  health.ts ('server-only')  server/initialPageState.ts  server/regionMeta.ts
  genrank/   slug.ts  allowlist.ts  schema.ts  cache.ts  quota.ts  client.ts  service.ts  runs.ts
  places/    kakaoSchemas.ts  kakaoLocal.ts  matching.ts
  course/    sectors.ts  anchors.ts  geo.ts  scoring.ts  engine.ts  orchestrator.ts  regions.ts  view.ts
  map/       types.ts  insets.ts  kakaoProvider.ts  svgProvider.ts  index.ts
  api/http.ts
scripts/smoke.mjs                                      # 실API 스모크 (키가 있을 때만 실행)
tests/  fixtures/                                      # Vitest 17개 파일 203개 테스트 + 실제 응답 형태의 픽스처(가상 데이터)
docs/screens/                                          # Playwright 검수 스크린샷
reference/  SPEC.md  CLAUDE.md  AGENTS.md  .env.example
```

### 데이터 흐름
- **GenRank v2** — `regions`(24h) · `questions/{leaf}--{region}/results`(6h) · `runs`(60s)를 서버 메모리 캐시(TTL + ETag/304 재검증 + single-flight)로만 사용하고, 응답 헤더의 쿼터(`X-Quota-*`)를 추적한다. 429는 `Retry-After`/`retry_at`을 존중하고 즉시 재시도하지 않으며, 코스 응답에는 `GENRANK_SKIPPED` 차분한 안내가 붙는다.
- **카카오 로컬** — 요청마다 실시간 호출(`cache:'no-store'`), 응답을 DB·파일·캐시·localStorage·로그에 저장하지 않는다. `/api/places/*`·`/api/course` 응답은 `Cache-Control: no-store`. 별점·리뷰 수는 만들지도 표시하지도 않는다.
- **앵커 리졸버(`lib/course/anchors.ts`)** — 순수 함수: `baseAnchorQueries`(부모 문맥 청사 쿼리), `addressMatchesRegion`(지역 토큰·상위 시도 검사), `isPublicOffice`/`isStation`/`isDongOffice`/`isJunkAnchor`, `guardMetersFor`(광역 5km · 비광역 8km). 단위 테스트로 `부산광역시 서구청` 오매칭·예정 청사·다이소/연못/한강/거리/아파트 같은 앵커를 차단한다.
- **추천 근거 점수(`lib/course/scoring.ts`)** — 공개 가중치(표면 편중 30 · 출처 빈곤 25 · 단일 출처 유형 15 · 4주 유지력 20 · 지도 확인 20 · 순위 변동 10)로 0~100 위험 점수를 계산하고 `trustScore = 100 − riskScore`, `tier`(`common`/`hidden`/`limited`), `mapStatus`(`verified`/`not_found`/`unverified`)를 돌려준다. 미검증(`null`)은 가중치만 분모에 남기고 가감점은 없다.
- **코스 조합 엔진(`lib/course/engine.ts`)** — 순수 함수. 칩별 필수 슬롯(음식·취미·산책), 상황별 정거장 수(혼자 2~3 · 데이트/친구와 3~4 · 기본 3), 목적 프리셋(소프트 선호 + 필수 규칙), 메인 앵커 스톱 1곳 + 800/1200m 도보 반경, AI 우선·카카오 보강, 좌표 없는 후보는 지도 코스에서 제외(후보 목록에는 유지), 중복 제거, seed 결정론, 2-opt 동선 최적화, 도보 시간(직선거리 × 1.25 ÷ 75m/분). `/api/course`는 `region`·`subarea`·`purpose`·`situation`·`food`·`hobby`·`mood`·`seed` 쿼리를 받는다.

## 데이터 출처 및 원칙
- **GenRank.com API v2** — 화면 표시 시 **`출처: GenRank.com`** 링크와 측정 주, 마지막 갱신 시각을 항상 노출한다.
- **카카오 로컬 API · 카카오맵 JS SDK** — 로컬 API 응답(좌표·상호·ID)은 저장·캐싱하지 않고 실시간 호출만 사용한다. REST 키는 서버에서만 사용한다.
- 실제 응답에 없는 값(별점·리뷰 수 등)은 표시하지 않는다. 런타임 코드·컴포넌트에 예시 가게·순위를 하드코딩하지 않는다.

## 검증 (DoD §5 대응)
```bash
npm ci
npm run lint
npm run typecheck
npm test                 # Vitest 17개 파일 / 205개 테스트
npm run build
npm run smoke            # (키가 있을 때만) 실API 스모크
```
- 커버 범위: 앵커 리졸버(부모 문맥 청사 쿼리·예정 청사 제외·지역 주소 매칭·junk 필터·여의도 도(道) 접미사 예외), 코스 엔진(필수 칩·상황별 정거장 수·메인 앵커 스톱·800/1200m 확장·AI 우선/카카오 보강·좌표 없는 후보 제외·목적 프리셋·도보 추정·2-opt), 취향 칩(헤어·네일·헬스·요가 + 산책 `광장`/바베큐 오매칭 차단), 점수(가중치·경계·미검증 공정성·`mapStatus`), 하위 동네 별칭 중복 제거, 지역 선택기(제주·세종·울산), 목적 바, GenRank 슬러그/화이트리스트/쿼터/캐시/새 주 무효화, 카카오 래퍼(파싱·no-store·재시도·오매칭 거부), API Route(`purpose=care`·`hobby=hair`·동네 보강 안내·`이 동네 실시간` 배지·`GENRANK_SKIPPED` 안내·비밀값 비노출), 컴포넌트(칩 0~2 선택·드로어·SSR 메타데이터·OG 이미지).
- v3 실환경 검수: 감사 지적 사례(`seoul-gwangjin/군자`·`자양`, `seoul-seongdong/성수`, `daejeon-dunsan`, `gwangju-sangmu`, `gg-ilsan/화정`, `seoul-gangnam/압구정·청담·대치`, `seoul-yongsan/이태원·한남`, `seoul-yeongdeungpo/여의도`, `seoul-seongdong/mood=walk`, `seoul-gwangjin/hobby=hair·purpose=care`)를 배포된 `/api/course`로 다시 확인하고 스크린샷 `downloads/nagan-gime-v3-*.png`로 남겼다.

## 공모전 제출 체크리스트 (GenRank.com 개발 트랙 2027 · 마감 2027-01-11 23:59 KST)
- [x] GenRank API v2 실연동 (서버 화이트리스트 프록시 경유, 실호출 확인)
- [x] 화면 내 `출처: GenRank.com` 링크 표기 + 측정 주 + 마지막 갱신 시각
- [x] SSR 첫 HTML 실데이터 + 84개 지역 전용 URL(`/r/{slug}`) + 지역별 메타데이터 + `og:image` + `robots.txt` + `sitemap.xml`
- [x] 새 주 측정 시 `questions/*` 캐시 자동 무효화(`/runs` 60초 TTL 감지)
- [x] API 키가 저장소·커밋·클라이언트 번들에 없음
- [x] 카카오 로컬 실시간 호출 전용(저장/캐시 없음), 응답 `Cache-Control: no-store`
- [x] 84개 지역 선택기 · 목적 프리셋 · 섹터 칩(0~2) · 하이브리드 도보 코스 · 추천 근거 분류 · AI 6곳 비교 드로어 · `카카오맵 길찾기`
- [ ] 공개 배포 URL (로그아웃 상태에서 핵심 기능 동작) — `https://dongnae-course.vercel.app`
- [ ] 배포 도메인을 카카오 JavaScript SDK 허용 도메인에 추가
- [ ] GitHub 공개 커밋 주소 (저장소 공개 전환 후)
- [ ] 공개 시연 영상 URL

## 알려진 한계
- 도보 시간은 직선거리 기반 추정치이며 실제 길찾기가 아니다. 실경로는 각 정거장의 `카카오맵 길찾기` 링크로 이어진다.
- 서버 캐시·쿼터 추적은 프로세스 메모리 기준이다(서버리스 인스턴스별로 집계).
- `/api/og`는 한국어 렌더링을 위해 Pretendard 서브셋(지역명 84개 + v3 브랜드 문구 글리프, 약 50KB×2)을 번들한다. OG 이미지에 새 문구를 추가하려면 서브셋을 다시 만들어야 한다.
- `lib/regionsSnapshot.ts`는 2026-12-21 GenRank `/regions` 응답에서 뽑은 84개 지역 스냅샷이며, API 키 없이 빌드·테스트할 때의 폴백으로만 쓰인다.
- 카카오 로컬 API가 별점·리뷰 수를 제공하지 않으므로 리뷰 기반 지표는 의도적으로 표시하지 않는다.
- SSR 첫 HTML은 하이드레이션용 코스 데이터(후보 100여 곳의 AI 매트릭스 포함)를 함께 실어 수백 KB~1MB 수준이다.

---
*초기 스캐폴딩과 `SPEC.md`는 피클(황인성 님의 개인 AI 비서)이 작성했고, 1차 구현은 Codex CLI + 피클 서브에이전트가, v3 개편(버그 14건 수정·하이브리드 800m 엔진·목적 프리셋)은 피클 배경 서브에이전트가 맡았다.*
