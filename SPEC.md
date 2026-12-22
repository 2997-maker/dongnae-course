# SPEC — 나간김에 (`dongnae-course`)

> **v3 개편 노트 (2026-12-22)**: 서비스명 → **「나간김에」**(부제: `나간 김에 다 끝내는 15분 도보 동네 코스`). 아래 본문의 `추천 근거 분류` 표현은 "추천 근거 분류"로, `근거 부족`는 `근거 부족`으로 읽는다. v3의 실제 구현 기준은 README의 "무엇을 하는가"이며, 핵심 변경은 (1) 정규화 앵커 리졸버(`lib/course/anchors.ts`), (2) 지역 범위 AI 검증 + 거리 가드, (3) 앵커 1곳 + 800m(소프트 1200m) 하이브리드 도보 엔진(AI 우선·카카오 보강, 좌표 없는 후보는 지도 코스 제외), (4) `이 동네 실시간` 보강과 1줄 안내, (5) 「오늘 뭐 하러 나가세요?」 목적 프리셋(`purpose=eat|culture|care|walk`)과 `services-beauty-hair`·`services-beauty-nails`·`services-fitness-gyms`·`services-fitness-yoga` 칩, (6) `카카오맵 길찾기` 링크, (7) 제주·세종·울산 선택기 노출, (8) 산책 칩 오매칭·미검증 공정성·429 안내 보강.

> GenRank.com 개발 트랙 공모전 2027 출품작 · **제출용(프로덕션) 구현 명세**
> 이 문서가 이 저장소의 단일 기준(single source of truth)이다.
> 구현 중 세부 판단이 필요하면 이 문서의 원칙(실제 데이터만, 비밀값 서버 격리, 카카오 약관 준수, Ink & Cobalt)을 우선한다.

---

## 0. 한눈에

- **무엇**: 동네를 고르고 섹터별 취향 칩(상황·음식·취미·무드, 각 0~2개)을 고르면, **GenRank.com AI 6곳 지수**(지역별 질문 결과·인용 출처·4주 추세)와 **카카오 로컬/지도 실시간 데이터**를 결합해
  1. 지도 위에서 바로 걷는 **동네 코스(기본 3곳)** 를 자동 조합하고,
  2. AI가 추천한 곳이 **진짜 여러 근거로 지지되는 곳인지, 아니면 소수 출처·단기 반짝 인용에 기댄 곳인지** 분류해 근거와 함께 보여준다.
- **누구를 위해**: "AI한테 물어보면 나오는 동네 맛집·카페·취미 스팟이 정말 괜찮은지 모르겠다"는 사람. 데이트·혼밥·친구와·LP샵·빈티지샵·독립서점 같은 취향 단위로 오늘 갈 코스를 한 번에 얻는다.
- **기본 지역**: 서울 강동구(`seoul-gangdong`) — **GenRank 84개 지역 전체 선택 가능**.
- **원칙**: MVP·더미 데이터 금지. 화면의 모든 수치·이름·순위·출처는 **실제 GenRank v2 API / 카카오 로컬 API 응답에서만** 나온다. 확인할 수 없는 값(예: 카카오 로컬 API가 주지 않는 별점·리뷰 수)은 **만들어 표시하지 않는다.**

### 시각 기준 (반드시 먼저 열어볼 것)
- `reference/genrank_tone_cobalt.html` — 사용자가 선택한 **Ink & Cobalt** 시안(**시각적 정본**). `<style>` 끝의 `/* ===== TONE B · Ink & Cobalt ===== */` 오버라이드 블록이 팔레트 정본이다.
- `reference/genrank_map_ui.html` — 원본 인터랙티브 프로토타입(기본 톤). **구조·인터랙션·데이터 모델 참고용**이며 색은 위 코발트 시안을 따른다. 두 파일 모두 예시 데이터가 들어 있는 정적 목업이므로 그 데이터를 런타임 코드로 옮기지 않는다.

---

## 1. 스택 · 프로젝트 구조

- **Next.js 15+ (App Router) + TypeScript(strict) + Tailwind CSS**(또는 토큰 기반 모듈 CSS). Tailwind를 쓸 경우 디자인 토큰은 §3의 CSS 변수로 정의하고 임의 색상 클래스를 남발하지 않는다.
- Node 20 LTS 이상. 패키지 매니저는 npm(`package-lock.json` 커밋). 런타임은 Node.js(API Route `runtime = 'nodejs'`).
- 배포: Vercel 또는 Cloudflare 등 서버 런타임이 있는 호스팅(정적 export 금지 — 서버 API Route 필요). `npm run build`는 **환경변수가 하나도 없는 상태에서도** 통과해야 한다(빌드 타임에 외부 API 호출 금지, 라우트/페이지는 요청 시 동적 처리).
- 테스트: **Vitest**(+ React Testing Library 필요 시). 외부 `fetch`는 테스트에서 주입/모킹한다. Playwright는 선택(설치 부담이 크면 DOM/CSS 테스트로 대체).
- 권장 구조(이름은 조정 가능하되 레이어 경계는 유지):

```text
app/
  layout.tsx  page.tsx  globals.css
  api/
    genrank/[...path]/route.ts     # GenRank v2 화이트리스트 프록시 (서버 캐시·쿼터 보호)
    places/search/route.ts         # 카카오 로컬 실시간 검색 (no-store)
    course/route.ts                # 코스 조합 오케스트레이션 (GenRank + Kakao)
    health/route.ts                # 키 설정 여부(boolean)만 반환
components/
  MapCanvas.tsx  MapFallback.tsx   # MapProvider 호스트 / OSM·SVG fallback
  RegionPicker.tsx  FilterChips.tsx  CoursePanel.tsx  PlaceCard.tsx
  PlaceDrawer.tsx  AiMatrix.tsx  HypeBadge.tsx  Sheet.tsx  Skeleton.tsx ...
lib/
  config.ts                        # env 읽기·검증(서버 전용 값은 server-only 가드)
  genrank/  client.ts  allowlist.ts  schema.ts  cache.ts  quota.ts  slug.ts
  places/   kakaoLocal.ts  kakaoSchemas.ts
  course/   sectors.ts  engine.ts  scoring.ts  geo.ts
  map/      types.ts  kakaoProvider.ts  osmProvider.ts  index.ts
tests/  fixtures/                  # 테스트 전용 응답 픽스처
reference/  genrank_map_ui.html  genrank_tone_cobalt.html  README.md
.env.example  .gitignore  README.md  CLAUDE.md  AGENTS.md  SPEC.md
```

- **확장성 요구**: 코스 조합(`lib/course/engine.ts`), 추천 근거 분류(`lib/course/scoring.ts`), 지도(`lib/map/types.ts`의 `MapProvider`), 데이터 소스(`lib/genrank/*`, `lib/places/*`)를 서로 분리한다. 새 데이터 소스·새 칩·새 지도 제공자를 파일 추가만으로 붙일 수 있어야 한다.

---

## 2. 데이터 & 보안 원칙 (최우선 — 위반 시 실패)

### 2.1 비밀값 격리
| 환경변수 | 사용 위치 | 절대 규칙 |
| --- | --- | --- |
| `GENRANK_API_KEY` | 서버 전용(`lib/genrank/client.ts`, API Route) | 클라이언트 번들·브라우저 요청·HTML에 노출 금지. `NEXT_PUBLIC_` 접두사 금지. 로그 출력 금지. |
| `KAKAO_REST_API_KEY` | 서버 전용(`lib/places/kakaoLocal.ts`, `/api/places/*`, `/api/course`) | 동일. 클라이언트에서 카카오 로컬을 직접 호출하지 않는다. |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 브라우저(카카오맵 JS SDK 로더) | JavaScript 키만. 카카오 디벨로퍼스에서 허용 도메인 제한을 전제로 사용. |

- `GENRANK_API_KEY`는 `Authorization: Bearer <key>`, 카카오 로컬은 `Authorization: KakaoAK <REST key>` 헤더로 **서버에서만** 호출한다.
- 저장소에 키를 커밋하지 않는다. `.env*`는 gitignore. `lib/config.ts`의 `import 'server-only'` 가드를 서버 모듈에 둔다.
- API Route 오류 응답·서버 로그에 키·Authorization 헤더·원문 응답을 남기지 않는다.
- `/api/health`는 `{ genrank: boolean, kakaoLocal: boolean, kakaoMap: boolean }`처럼 **설정 여부만** 반환한다.

### 2.2 GenRank.com API v2 (출처 표기 필수)
- Base: `https://www.genrank.com/api/v2` (필요 시 `GENRANK_API_BASE`로 오버라이드). 모든 요청에 `Authorization: Bearer $GENRANK_API_KEY`, 쿼리 `language=ko`. **CORS 헤더가 없으므로 서버에서만 호출.**
- 주요 엔드포인트(모두 GET, 응답 오류는 `{ error, code }`):

| 용도 | 엔드포인트 | 비고 |
| --- | --- | --- |
| 84개 지역 + 리프 목록 | `/regions?language=ko` | `regions[].{id,slug,level,parent_id,name_ko,name_en,aliases,leaves:[{key,published,weeks_measured}]}` |
| AI 패널(표면) 목록 | `/models?language=ko&scope=regional` | `models[].{model_id,name,provider,weight}` |
| 지역 질문 결과 | `/questions/{leafKey}--{regionSlug}/results?language=ko` | 예: `places-cafes--seoul-gangdong`. `question`, `models[]`, `responses[]`(`model_id`, `response_text`, `entities[]`, `citations[{url,domain,title,type}]`), `cells_4w`(4주 셀), `entities[]` |
| 질문 히스토리 | `/questions/{slug}/history?language=ko&entity={id}&weeks=8` | 주간 순위·언급 추이(쿼터 여유 있을 때만) |
| 일괄 결과 | `/questions/results?slugs=a,b&language=ko` | 최대 50개, **질문 수만큼 쿼터 차감** |
| 카테고리 | `/categories?language=ko`, `/categories/{key}`, `/categories/{key}/rankings|history|matrix|citations` | 622개 카테고리(2026-12 기준) |
| 엔티티 | `/entities/{id}`, `/entities/{id}/overview`, `/entities/search?q=` | 브랜드 상세·지역 순위·4주 추세 |
| 운영 | `/runs?language=ko&scope=regional` | 주간 배치 상태. 새 주 완료 시 캐시 무효화 트리거 |

- **쿼터(사이트 발급 키 기준)**: 분당 10건 · 일 100건 · 월 1,000건. 응답 헤더 `X-RateLimit-*`, `X-Quota-*` 제공. 429 `RATE_LIMITED`/`QUOTA_EXCEEDED`는 `Retry-After`/`retry_at`을 존중하고 **즉시 재시도 금지**. 429 응답도 분당 한도를 소모하므로 대기 후 호출.
- **캐시·신선도**: 응답은 `ETag`/`If-None-Match`(304) 지원, 서버 캐시 5분(`/runs` 60초). 한국 지수는 주간(일요일 00:00 KST 시작) 갱신·`runs.status === 'completed'`일 때 확정.
  - 서버에서 `path+query` 키로 캐시(TTL 예: `/regions` 24시간, `/questions/.../results` 6시간, 그 외 1시간). `ETag` 저장해 재검증 시 304 활용. in-flight 중복 요청은 single-flight로 합침.
  - 쿼터 보호: 프로세스(또는 호스팅 KV) 수준에서 분/일/월 호출 수를 세고, 일 100건에 근접하면 화면에 "오늘 갱신 한도에 가까움"을 표시하고 자동 재요청을 멈춘다. 한도 소진 시 캐시된 결과 + "마지막 갱신" 시각을 보여준다.
  - **화면에 마지막 갱신 시각**과 **`출처: GenRank.com`** 문구를 항상 노출한다(결과 카드/드로어/푸터). 이는 공모전 예선 필수 요건이다.
- **84개 지역 전수 지원**: `/regions`로 받은 84개 지역을 시/도(부모) 기준으로 묶어 검색 가능한 선택기로 제공. 기본 선택 `seoul-gangdong`. 선택 지역의 `leaves` 중 우리 섹터에 대응하는 키를 매핑해 사용한다(아래 §4.2). 특정 지역에 해당 leaf가 없으면 그 섹터는 "이 지역은 AI 지수 데이터가 없어 지도 실시간 후보만 사용"임을 표시한다.
- **84개 지역 × 27~65개 leaf를 모두 미리 받지 않는다**(쿼터상 불가). 요청된 지역·관련 leaf만 온디맨드로 가져오고 캐시한다. 전 지역 카탈로그(지역명·leaf 목록)만 `/regions` 1콜로 확보해 캐시한다.

### 2.3 카카오 디벨로퍼스 약관 준수 (실시간 호출 전용)
- **카카오 로컬 API 응답(좌표·상호·ID·주소 등)은 DB·파일·캐시·로컬스토리지에 저장 금지.** 요청마다 실시간 호출한다.
  - `/api/places/*` 및 `/api/course` 응답은 `Cache-Control: no-store`. 서버 메모리에도 저장하지 않는다(요청 처리 중에만 사용). GenRank 캐시 안에 카카오 좌표·ID를 섞어 넣지 않는다.
  - 카카오 Local API 호출 결과를 analytics/로그로 남기지 않는다.
- 카카오 로컬 API(서버): `https://dapi.kakao.com/v2/local/search/keyword.json`, `category.json`, `coord2regioncode.json`, `address.json` 등. 헤더 `Authorization: KakaoAK $KAKAO_REST_API_KEY`. 응답 `documents[]`(id, place_name, category_name, category_group_code, phone, address_name, road_address_name, x(lng), y(lat), place_url, distance).
  - Grok/기타가 아니라 실제 응답 필드만 사용한다. 카카오 로컬 API는 **별점·리뷰 수를 제공하지 않는다 → UI에 별점·리뷰 수를 표시하지 않는다.** (프로토타입의 네이버/카카오 평점·블로그 수는 예시 목업이며 런타임으로 옮기지 않는다.)
- 카카오맵 JS SDK(브라우저): `NEXT_PUBLIC_KAKAO_MAP_KEY`가 있으면 `https://dapi.kakao.com/v2/maps/sdk.js?appkey=...&autoload=false&libraries=services,clusterer`를 동적으로 로드해 `MapProvider`로 사용. SDK 로드 실패(도메인 미등록·네트워크·차단) 시 자동으로 OSM/SVG fallback으로 전환하고 지도를 쓸 수 있게 한다.
- **카카오 디벨로퍼스 앱 현황(2026-12-21 기준, 키 값은 비밀)**: 앱 이름은 초기 등록명 그대로(앱 ID `1704618`), 카카오맵 API 활성화(일간 무료 쿼터 포함), JavaScript SDK 허용 도메인에 `http://localhost:3000`, `http://127.0.0.1:3000` 등록됨. 키는 볼트에 `KAKAO_REST_API_KEY`(REST API 키)와 `KAKAO_JS_KEY`(JavaScript 키 → `NEXT_PUBLIC_KAKAO_MAP_KEY`로 주입)로 보관되어 있다. **값은 저장소·문서·로그 어디에도 쓰지 않는다.** 로컬 개발 시 `.env.local`에 주입해 검증하고, 배포 시에는 배포 도메인을 JavaScript SDK 허용 도메인에 추가해야 한다(README의 배포 체크리스트에 포함).

### 2.4 제3자 데이터 표기·검증
- 모든 표시 데이터는 실제 응답 기반. **하드코딩된 가짜 가게·가짜 순위·가짜 후기를 런타임 코드·컴포넌트에 넣지 않는다.** 테스트 픽스처는 `tests/fixtures/`에만 둔다.
- 출처 링크: AI 인용 출처는 `citations[].url` 원문 링크로 연결하고 도메인을 표시. `GenRank.com` 개별 페이지 딥링크가 확인되면 함께 연결(추측 URL 생성 금지).
- 표시 문구: "GenRank.com AI 지수 × 카카오 지도 실시간", "출처: GenRank.com".

---

## 3. 디자인 시스템 — Ink & Cobalt

`reference/genrank_tone_cobalt.html`이 시각적 정본이다. 토큰은 `app/globals.css`(또는 `styles/tokens.css`)의 CSS 변수로 정의하고 컴포넌트는 토큰만 사용한다.

```css
:root{
  /* Brand — Ink & Cobalt */
  --ink:#18181B;          /* 주 액션 버튼(잉크 차콜), 선택 핀 라벨 */
  --ink-hover:#27272A;
  --cobalt:#2563EB;       /* 포커스·선택 칩·핀·경로선·링크 */
  --cobalt-700:#1D4ED8; --cobalt-800:#1E40AF;
  --cobalt-50:#EEF3FF; --cobalt-100:#DBE6FE; --cobalt-border:#C7D7FD;
  --emerald:#059669;      /* AI 검증 뱃지 아이콘·신뢰 바 */
  --emerald-700:#047857; --emerald-800:#065F46;
  --emerald-50:#ECFDF5; --emerald-100:#D1FAE5; --emerald-border:#A7F3D0;
  /* Surface & neutrals */
  --map-bg:#F4F5F7; --surface:#FFFFFF; --soft:#F4F5F7;
  --line:#ECEFF3; --line-2:#D9DEE7;
  --ink-1:#111827; --ink-2:#374151; --ink-3:#4B5563; --sub:#6B7280; --sub-2:#98A0AB;
  /* Status */
  --amber:#F59E0B; --amber-700:#B45309; --amber-50:#FFF8EB; --red:#E5484D;
  /* Map (라이트, 쿨 뉴트럴) */
  --map-water:#B7D5F4; --map-water-stroke:#9AC4EC; --map-park:#D9EBE0; --map-pitch:#C8E2D3;
  --map-building:#E4E8EE;
  --map-road-fill:#F5E5B8; --map-road-trunk-fill:#F1DFAC;
  --map-road-casing:#DDE2EA; --map-road-secondary:#CDD5E0; --map-road-primary:#E0C993; --map-road-trunk:#DBBE80;
  --line5:#9B6BB8; --line8:#E4559B; --line9:#B39B5E;
  /* Elevation */
  --panel-shadow:0 1px 2px rgba(15,23,42,.06), 0 10px 30px rgba(15,23,42,.14);
  --chip-shadow:0 1px 2px rgba(15,23,42,.10), 0 3px 10px rgba(15,23,42,.08);
}
```

- **적용 규칙**
  - 주 CTA(코스 만들기 등): `--ink` 바탕 + 흰 글자, 호버 `--ink-hover`, 아이콘 포인트 `#93C5FD`.
  - 선택 칩: `--cobalt` 바탕 흰 글자(호버 `--cobalt-700`). 선택된 핀: 잉크 점 + 코발트 링. 경로선: 코발트.
  - AI 검증 뱃지·신뢰 바: `--emerald-50/100` 배경, `--emerald-border` 테두리, `--emerald-700/800` 글자, 아이콘 `--emerald`.
  - 근거 부족: `--amber` 계열(핀 amber, 뱃지 `--amber-50`, 글자 `--amber-700`).
  - 포커스 링: `2px solid var(--cobalt)` + offset 2px. `:focus-visible` 필수.
- **레이아웃**
  - **390px 모바일**: 전체 화면 지도 + 상단 플로팅 검색/지역 선택 + 가로 스크롤 칩 행 + **드래그 가능한 바텀시트**(핸들, 스냅: 접힘/중간/확대, `env(safe-area-inset-bottom)`). 터치 타깃 ≥ 44px.
  - **1440px 데스크톱**: 전체 화면 지도 + **좌측 사이드 패널(약 400~420px)**(패널 헤더·지역 선택·요약·탭[코스/근거 부족]·스팟 리스트·푸터). 상세는 **우측 드로어**(또는 오버레이)로 열고 닫기·포커스 이동 지원.
  - 중간 폭(768~1024px)도 깨지지 않게.
- **미감**: 전형적인 AI 대시보드 금지 — 보라색 그라데이션, 카드 그리드, 알약 버튼 남발, 설명 문단 나열 금지. 콘텐츠(지도·핀·코스)가 화면을 꽉 채우고 UI 크롬은 유리처럼 얇게. Pretendard Variable(폴백 시스템 한글 폰트). 숫자·라벨은 절제된 크기 위계, 여백은 촘촘하되 숨 쉬게.
- **모션**: 짧고 절제(120~220ms). `prefers-reduced-motion` 존중.
- **접근성**: 버튼·탭 `aria-selected`/`aria-pressed`, 드로어 `role="dialog"` `aria-modal` + ESC 닫기 + 포커스 트랩(또는 최소한 포커스 복귀), 지도 핀에 텍스트 대체(목록과 동기화), 색 대비 WCAG AA.

---

## 4. 기능 명세 (제출용 1차 마일스톤 — 전부 실제 데이터)

### 4.1 지역 선택 (84개 전체)
- `/api/genrank/regions`로 84개 지역 로드(서버 캐시). `level`/`parent_id`로 시·도 그룹핑, 이름·별칭(`aliases`) 검색, 최근 선택 기억(브라우저 저장은 **지역 slug만** — 카카오 데이터 아님).
- 기본값 `seoul-gangdong`. URL 쿼리 `?region=seoul-gangdong`과 동기화(공유 시 유지).
- 지역을 바꾸면 해당 지역의 leaf 매핑·코스·후보를 다시 로드. 로딩 스켈레톤·실패 재시도·데이터 없는 지역 빈 상태 처리.

### 4.2 섹터 칩 필터 (각 0~2개)
프로토타입과 동일한 4섹터 구조. **각 섹터에서 최대 2개**까지 선택(2개 선택된 상태에서 제3의 칩은 비활성/`off` 표시 또는 가장 오래된 선택 교체 — 프로토타입은 흐리게 `off` 처리).

| 섹터 | 칩(예시 — 실제 데이터 매핑 가능 범위에서 확정) | 주 데이터 소스 |
| --- | --- | --- |
| **상황** | 혼자 · 데이트 · 친구와 | 코스 구성 규칙(정거장 수·유형 조합·좌석/활동 유형) |
| **음식** | 일식 · 카페·디저트 · 브런치 · 파스타 | GenRank 지역 leaf(`places-dining`, `places-cafes` 등 — `/regions`의 `leaves` 보고 매핑) + 카카오 실시간 보강 |
| **취미** | LP·음반샵 · 빈티지·편집샵 · 독립서점 · 전시 | GenRank에 대응 leaf가 있으면 GenRank, 없으면 카카오 로컬 키워드/카테고리 실시간 검색 |
| **무드** | 조용한 · 레트로 · 힙한 · 산책하기 좋은 | 실제 데이터에서 확인 가능한 신호로만 점수화(아래) |

- **음식 칩은 반드시 코스에 반영**: 선택한 음식 칩에 해당하는 장소가 코스에 1곳 이상 포함되어야 한다(예: `일식` → 카카오 `category_name`/GenRank 카테고리가 일식·라멘·돈카츠·스시·초밥·사시미·우동·소바 계열). 해당 후보가 없으면 그 사실을 명확히 알리고 인접 카테고리 대안을 제시(임의로 다른 음식으로 채우지 않는다).
- **취미 칩**: 카카오 로컬 키워드 검색 예 — `"{지역명} LP 음반"`, `"{지역명} 바이닐"`, `"{지역명} 빈티지샵"`, `"{지역명} 편집샵"`, `"{지역명} 독립서점"`, `"{지역명} 전시"` / 카테고리 검색(서점 `CT1`, 문화·전시 등). 결과는 **지도 실시간 검증** 뱃지로 구분한다.
- **무드·상황은 '사실'이 아니라 '구성 규칙'**: 확인할 수 없는 사실(예: "조용한 매장"이라는 주장)을 데이터에서 만들지 않는다. 대신 코스 구성·정렬에 쓰이는 규칙임을 UI에 드러낸다(예: `산책하기 좋은` → 카카오 `AT4` 공원·산책로 후보를 코스에 1곳, `레트로` → 빈티지·LP·노포 계열 선호, `조용한` → 독립서점·카페 계열 선호, `힙한` → 빈티지·LP·전시 계열 선호, `혼자` → 좌석 유형이 단순한 곳 우선, `데이트`/`친구와` → 3곳 이상·활동/카페 조합). 규칙은 `lib/course/sectors.ts` 한 곳에 문서화하고 테스트한다.
- 선택 칩이 하나도 없을 때: 기본 코스(지역 대표 AI 추천 상위 + 카페/취미 1곳)를 자동 제안.

### 4.3 코스 자동 조합 엔진 (`lib/course/engine.ts`, 순수 함수)
입력: `{ region, chips, seed? }`. 출력: `{ stops: Spot[3±], totalWalkingMin, avgTrust, appliedRules[] }`.

1. **후보 수집**
   - GenRank: 선택 지역의 관련 leaf(최대 2~3개 — 쿼터 보호)에 대해 `/questions/{leaf}--{regionSlug}/results?language=ko`를 서버에서 호출(캐시). 응답의 `entities`(순위 있는 브랜드/장소)와 `responses`의 모델별 언급·인용을 합쳐 `AiPlaceCandidate` 생성.
   - 카카오: 취미·무드·산책 후보 및 AI 후보의 **실존·좌표 확인**을 위해 서버에서 실시간 검색(`/api/places/search` 내부 호출 또는 `lib/places` 직접). AI 후보 이름 + 지역명으로 키워드 검색 → 이름 유사도(정규화 편집거리/부분일치)·카테고리 적합도로 최적 매칭(오매칭 방지). 매칭 실패 시 좌표 없이 "지도 미확인" 후보로 두되 코스 핀에는 표시하지 않거나 경고와 함께 별도 처리.
   - 카카오 호출은 **요청당 상한**(예: AI 후보 상위 10곳 검증 + 칩당 검색 1~2회)을 두고, 실패한 검색은 재시도 1회 후 건너뛴다(전체 실패로 만들지 않는다).
2. **추천 근거 분류 점수** (§4.4) 계산 → `trustScore`.
3. **선택 규칙**
   - 정거장 수: 기본 3곳(`상황` 칩에 따라 2~4곳: 혼자 → 2~3, 데이트/친구와 → 3~4).
   - 필수 슬롯: 선택한 음식 칩 1곳 이상(§4.2), 취미 칩 선택 시 해당 취미 1곳 이상, `산책하기 좋은` 선택 시 공원/산책로 1곳.
   - 나머지 슬롯: `trustScore` 높은 순 + 카테고리 다양성(같은 카테고리 2곳 연속 금지) + 근거 부족(`trustScore < 50`)는 슬롯당 최대 1곳·후보가 부족할 때만.
   - 동일 카카오 place id 중복 제거, 폐업/검색 불가 제외.
4. **동선 정렬**: 출발 앵커(지역 대표 지하철역/중심 좌표 — 카카오 지역 검색으로 얻은 실시간 좌표 또는 첫 후보)에서 최근접 이웃 + 2-opt로 도보 이동 최소화. 이동 시간은 직선거리 × 1.25 우회계수 ÷ 75m/분(도보 약 4.5km/h)으로 **추정치**임을 표기. (카카오내비 길찾기 API는 사용하지 않는다.)
5. **시드/재섞기**: 같은 입력·같은 시드는 같은 코스(결정론적). "다른 코스 보기"는 seed를 바꿔 재계산(가능하면 이미 본 조합 회피).
6. **표시 요약**: `3곳 · 총 도보 14분(추정) · 평균 AI 신뢰도 88%` 형식. 각 스팟 카드에 반영된 규칙 뱃지("일식 선택 반영", "AI 4/6곳 추천 · 출처 5개 분산", "지도 실시간 검증", "근거 부족").

### 4.4 추천 근거 분류 (`lib/course/scoring.ts`, 규칙 공개·결정론적)
목표: **리뷰/광고(또는 소수의 출처) 대비 실제 AI 인용·추세의 괴리**를 잡아내는 것. 모든 입력은 실제 API 응답에서 나온다.

입력 신호(가능한 것만 사용, 없으면 `null`로 두고 가중치 재분배):
- `surfaceCount`: 이 지역·질문 결과의 `responses[]`에서 해당 엔티티를 언급/추천한 **서로 다른 `model_id` 수** (패널 표면 수 N).
- `meanRank`: 표면별 순위 평균(제공되는 경우).
- `citations`: 해당 엔티티를 언급한 응답들의 `citations[]` → `distinctDomains` 수, 도메인 유형 분포(`type` 또는 도메인 휴리스틱: map/blog/community/media/…), 최다 단일 도메인 비중 `topDomainShare`.
- `retention`: `cells_4w`(또는 `/history`)에서 4주 중 실제 언급된 주 수와 4주 포함률(`inclusion_rate_4w`류 지표), 추세(상승/유지/하락).
- `kakaoMatch`: 카카오 실시간 검색 결과의 존재 여부·이름 유사도·카테고리 일치·거리.
- `citationPages`: 같은 단일 페이지/단일 출처가 여러 후보에 반복 인용되는 정도(가능하면).

점수(0~100, 높을수록 위험 점수) — 가중치는 `scoring.ts` 상수로 분리하고 테스트:

| 신호 | 조건 | 가점 |
| --- | --- | --- |
| 표면 편중 | 1개 표면에서만 언급 | +30 |
| 표면 편중 | 2개 표면 | +15 |
| 출처 빈곤 | 인용 도메인 0개 | +25 |
| 출처 빈곤 | 인용 도메인 1개 | +20 |
| 단일 출처 유형 | 인용이 블로그/커뮤니티 1개 도메인에만 쏠림(`topDomainShare ≥ 0.8`) | +15 |
| 4주 유지력 낮음 | 4주 중 언급 1주 이하 또는 포함률 < 0.25 | +20 |
| 4주 유지력 낮음 | 2주 또는 포함률 < 0.5 | +10 |
| 지도 미확인 | 카카오 실시간 검색에서 매칭 실패 | +20 |
| 지도 불일치 | 이름 유사도 낮음 또는 카테고리 불일치 | +10 |
| 순위 변동 큼 | 4주간 순위 편차 큼(데이터 있을 때) | +10 |

`trustScore = 100 - min(100, riskScore)`.
- `trustScore ≥ 75`: **검증** (emerald) — "AI N/M곳 추천 · 출처 K개 분산".
- `50 ≤ trustScore < 75`: **보통** (neutral) — "AI N/M곳 추천 · 근거 보통".
- `trustScore < 50`: **근거 부족** (amber) — "AI만 1곳 추천 · 단일 출처" 등 **이유 요약을 카드에 바로 표시**.
- **설명 가능성**: 드로어에서 각 감점 요인이 원자료와 함께 보여야 한다(예: "언급한 AI 표면: ChatGPT 1곳", "인용 도메인: blog.example.com 1개", "4주 중 1주만 언급", "카카오 지도에서 '○○○'로 확인됨/확인 안 됨").
- 제품 표기: 추천 근거 분류은 **휴리스틱**이며 사실 판정이 아님을 드로어 하단에 짧게 명시한다.

### 4.5 AI 6곳(표면) 비교 드로어
- `responses[]`를 표면(모델)별로 매트릭스: 각 AI의 언급 여부·순위·인용 수 + 답변 발췌(`response_text` 일부, 안전하게 이스케이프) + 인용 출처 링크 목록(도메인/제목/URL).
- 4주 셀(`cells_4w`) 시각화: 주별 언급·포함률(작은 spark/bar), 갱신 주(`from_week`~`to_week`).
- 근거 부족 카드(위 점수)와 근거 목록, "이 장소가 AI에게 추천된 방식" 요약.
- 카카오 실시간 확인 결과: 지도 링크(`place_url`), 주소, 카테고리, 전화(있으면) — **실시간 응답**임을 표기. 별점·리뷰 수 같은 제공되지 않는 값은 표시 금지.
- 취미 스팟(카카오만 있는 후보): "취미 섹터 · 지도 실시간 검증" 드로어로 GenRank 데이터가 없음을 명확히 표기(AI 매트릭스 대신 카카오 정보·거리·도보 동선).
- 키보드 ESC/닫기, 모바일에서는 바텀시트형 드로어.

### 4.6 상태 처리 (프로덕션 품질)
- **로딩**: 지도 위 스켈레톤(시트/패널 카드 3개), 버튼 비활성·스피너. 300ms 이상 걸릴 때만 표시(깜빡임 최소화).
- **에러**: 
  - 키 미설정(`/api/health` false) → 화면에 "서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다" 안내 카드(개발자용 체크리스트) — 가짜 데이터로 대체하지 않는다.
  - GenRank 429 `QUOTA_EXCEEDED`/`RATE_LIMITED` → `Retry-After` 안내 + 캐시가 있으면 캐시 결과 + "마지막 갱신" 표시. 5xx/네트워크 → 재시도 버튼.
  - 카카오 실패 → AI 지수 기반 후보만으로 코스 구성 + "지도 실시간 확인 일부 실패" 배너.
  - 렌더 오류 → `error.tsx`(App Router) 및 드로어 단위 에러 경계.
- **빈 상태**: 선택 지역/칩 조합에 후보 0 → "이 조합의 후보가 없어요" + 칩 제거/인접 추천 제안.
- **타임아웃**: 서버 fetch에 `AbortSignal.timeout(8000)` 등 적용, 전체 코스 응답 목표 < 4초(캐시 히트 시 < 1초).
- **접근성/키보드**: 칩 토글, 탭 전환, 드로어 포커스 이동, 목록↔핀 선택 동기화.

### 4.7 서버 API 계약 (예시 — 내부 구현은 조정 가능)
- `GET /api/health` → `{ genrank: boolean, kakaoLocal: boolean, kakaoMap: boolean, quota?: {...} }`
- `GET /api/genrank/regions` → 84개 지역(+leaf 목록) 캐시 응답.
- `GET /api/genrank/[...path]` → 화이트리스트 프록시(§2.2 경로만, `language=ko` 강제, GET만, slug 정규식 검증, 캐시·쿼터 가드). **임의 URL·경로를 열어주지 않는다.**
- `GET /api/places/search?query=&region=&type=keyword|hobby...` → 카카오 로컬 실시간 호출 래퍼(`no-store`).
- `GET /api/course?region=seoul-gangdong&situation=&food=&hobby=&mood=&seed=` → 코스 + 후보 + 추천 근거 분류 + `attribution:"출처: GenRank.com"` + `updatedAt` + `warnings[]`(`no-store`).
- 오류 형식: `{ error: { code: string, message: string, retryAfter?: number } }` + 적절한 HTTP 상태. 응답에 원비밀값·원요청 헤더 절대 포함 금지.

---

## 5. 완료 기준 (Definition of Done) — 검증 명령 포함

구현 후 아래를 **실제로 실행**해 통과 증거를 남긴다(보고만 믿지 않는다).

- [ ] `npm ci` 성공, `package-lock.json` 커밋됨.
- [ ] `npm run lint` 통과 (ESLint).
- [ ] `npx tsc --noEmit` 통과 (strict).
- [ ] `npm test` 통과 — 최소 다음을 포함:
  - [ ] 코스 엔진: 칩 반영(음식 필수 포함·취미 필수·최대 2개 선택 규칙·2곳/3곳/4곳 상황 규칙), 중복 제거, 결정론적 seed, 도보 시간 추정.
  - [ ] 위험 점수: 각 신호별 가점·경계값(≥75/50/>50)·입력 누락 시 재분배, 근거 설명 문자열.
  - [ ] GenRank 슬러그 빌더(`${leaf}--${region}`)·경로 화이트리스트(허용/거부 케이스)·쿼터/Retry-After 처리·304/ETag 캐시(모킹).
  - [ ] 카카오 로컬 래퍼: 응답 파싱, `no-store` 헤더, 이름 매칭 로직(오매칭 거부 케이스), 응답을 캐시에 남기지 않음.
  - [ ] API Route: 키 미설정 시 명확한 오류, 비밀값이 응답/로그에 나오지 않음(문자열 검사), 잘못된 쿼리 검증.
  - [ ] 컴포넌트: 칩 0~2 선택 동작, 로딩/에러/빈 상태 렌더, `출처: GenRank.com` 문구 존재.
- [ ] `npm run build` 통과 — **환경변수 없이** 실행해도 성공(빌드 타임 외부 호출 없음).
- [ ] 런타임 하드코딩 목업 데이터 없음: `tests/fixtures/` 밖에 예시 가게/평점/순위 배열이 없다.
- [ ] 비밀값 격리: `GENRANK_API_KEY`/`KAKAO_REST_API_KEY` 사용처가 서버 모듈·Route뿐이고 `NEXT_PUBLIC_` 접두사·클라이언트 번들 유입 없음. `.env*` 커밋 없음.
- [ ] 카카오 약관: `/api/places/*`·`/api/course` `Cache-Control: no-store`, 카카오 응답을 파일·DB·캐시·로그에 남기지 않음.
- [ ] Ink & Cobalt 토큰 적용(§3): 주 CTA `#18181B`, 선택 칩·핀·포커스 `#2563EB`, AI 뱃지 `#059669`, 지도 바탕 `#F4F5F7`. 프로토타입의 초록/파랑(`#03C75A`, `#3182F6`) 잔재 없음(`grep` 확인).
- [ ] 반응형: 390px 모바일 바텀시트 + 1440px 데스크톱 사이드 패널 동작. 가능하면 Playwright 스크린샷 2장(모바일/데스크톱)을 `docs/screens/` 또는 검증 산출물로 남김(불가 시 CSS/DOM 테스트로 검증).
- [ ] 84개 지역 선택기: `/regions` 응답 기반 전체 목록·검색·기본 강동구·URL 동기화.
- [ ] `출처: GenRank.com` 및 마지막 갱신 시각이 GenRank 데이터가 보이는 모든 화면(패널 푸터·드로어·요약)에 표시.
- [ ] README에 실행법·환경변수·구조·공모전 체크리스트·출처 표기가 최신 상태로 정리됨.
- [ ] 미해결/한계(예: 실제 키로의 라이브 호출은 키가 주입된 환경에서만 가능)를 최종 보고에 솔직히 기재.

> **참고(검증 환경)**: AI 팀 러너에는 `GENRANK_API_KEY`·`KAKAO_REST_API_KEY`·`NEXT_PUBLIC_KAKAO_MAP_KEY`(볼트의 `KAKAO_REST_API_KEY`, `KAKAO_JS_KEY`, `GENRANK_API_KEY`)가 주입되어 있지 않다. 따라서 자동 검증은 **모킹된 fetch + 실제 응답 형태의 픽스처**(이 문서 §2.2/§2.3의 필드 기준)로 수행하고, 실제 API 실호출 스모크 테스트는 키가 있는 환경(로컬/배포)에서 수행하도록 `npm run smoke`(선택) 같은 스크립트와 README 안내를 남긴다. **비밀값을 저장소·워크플로 파일에 적지 않는다.**

---

## 6. 향후 업그레이드 포인트 (확장을 열어 두되 1차에선 인터페이스/구조만 마련)
1. **URL 기반 코스 공유**: `/course?region=...&situation=...&food=...&hobby=...&mood=...&seed=...` 딥링크 + 공유 카드(OG 이미지) — 1차부터 상태를 URL과 동기화해 두면 그대로 확장 가능.
2. **커스텀 스팟 추가**: 사용자가 카카오 실시간 검색으로 스팟을 코스에 끼워 넣기(저장 금지, 코스 상태는 URL/세션에만).
3. **상세 AI 인용 출처 리포트**: `/entities/{id}/overview`, `/questions/{slug}/history` 등을 활용한 장소별 4주 리포트·출처 도메인 분포 차트.
4. **주간 스냅샷/알림**: `/runs`로 주간 갱신 감지 → 지역 핫스팟 변동 브리핑(GenRank 캐시로만).
5. **지역 확장/다국어**: `language=en` 인덱스, 카카오 외 지도 어댑터(`MapProvider` 교체).
6. **모듈 경계**: 새 섹터 칩·새 데이터 소스·새 지도 제공자는 레지스트리(`sectors.ts`, `map/index.ts`)에 등록만 하면 되도록 설계.

---

## 7. 제약 (반드시 지킬 것)
- 비밀값 파일(`~/.codex/auth.json`, `.env`, `*.pem`, SSH 키, 토큰)을 읽거나 출력하거나 저장소에 쓰지 않는다. API 키 값을 코드·주석·문서·테스트 픽스처에 넣지 않는다.
- 커밋·푸시·브랜치 생성·PR 생성은 Claude/Codex가 하지 않는다(워크플로가 처리). 작업 디렉터리 밖 파일은 건드리지 않는다.
- 기존 파일(`reference/*`, `SPEC.md`, `CLAUDE.md`, `AGENTS.md`, `README.md`, `.gitignore`, `.env.example`)의 의도적 내용은 유지하고, 문서 갱신은 사실에 근거해서만 한다.
- 라이선스 없는 외부 에셋(폰트 제외 — Pretendard는 OFL), 지도 타일 이용약관(OSM 타일은 적정 사용·User-Agent/attribution 표기), 카카오 SDK 약관 준수.
- 과금·외부 전송·삭제(`rm -rf`) 같은 파괴적 명령을 사용자 확인 없이 수행하지 않는다.
