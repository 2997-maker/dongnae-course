# 동네 AI 코스 & 허수 판독기 (`dongnae-course`)

> **GenRank.com 개발 트랙 공모전 2027** 출품작 · 비공개 저장소(제출 시 공개 전환)
> 동네를 고르고 취향 칩(상황·음식·취미·무드)을 고르면, **GenRank.com AI 6곳 지수**와 **카카오 로컬/지도 실시간 데이터**로 걷기 좋은 동네 코스를 조합하고, AI 추천이 '허수'인지 판독해 주는 지도 서비스.

- 상태: **초기 스캐폴딩 완료 — 구현은 `Cloud-devbox` AI 팀(Claude 지휘 → Codex 구현)이 `SPEC.md` 기준으로 이어서 진행**
- 단일 기준 문서: [`SPEC.md`](./SPEC.md) (아키텍처 · 디자인 시스템 · 데이터/보안 원칙 · 기능 · 완료 기준)
- 시각 정본: [`reference/genrank_tone_cobalt.html`](./reference/genrank_tone_cobalt.html) — **Ink & Cobalt**
- 구조 참고용 원본 프로토타입: [`reference/genrank_map_ui.html`](./reference/genrank_map_ui.html)

## 무엇을 하는가
1. **84개 지역 전체 선택** — GenRank v2 `/regions` 기준, 기본값 서울 강동구(`seoul-gangdong`).
2. **섹터별 칩 필터(각 0~2개)** — 상황(혼자·데이트·친구와) · 음식(일식·카페·디저트·브런치·파스타) · 취미(LP·음반샵·빈티지·편집샵·독립서점·전시) · 무드(조용한·레트로·힙한·산책하기 좋은).
3. **코스 자동 조합** — 선택한 음식/취미를 반드시 반영해 도보 동선 2~4곳을 지도 위에 표시(총 도보 시간 추정, 평균 AI 신뢰도).
4. **허수 판독** — AI 표면(6곳) 중 몇 곳이 언급했는지, 인용 출처가 여러 도메인으로 분산됐는지, 4주간 유지됐는지, 카카오 지도에서 실존하는지를 규칙적으로 점수화해 **허수 주의**를 경고.
5. **AI 6곳 비교 드로어** — 표면별 언급·순위·인용 출처 링크·4주 추세.

## 디자인 톤 — Ink & Cobalt
| 토큰 | 값 | 용도 |
| --- | --- | --- |
| Ink | `#18181B` | 주 액션(잉크 차콜) 버튼, 선택 핀 |
| Cobalt | `#2563EB` | 포커스 링, 선택 칩, 핀, 경로선 |
| Emerald | `#059669` | AI 검증 뱃지·신뢰 바 |
| Map base | `#F4F5F7` | 쿨 뉴트럴 지도 바탕 |

- 390px 모바일: 전체 화면 지도 + 드래그 바텀시트 / 1440px 데스크톱: 전체 화면 지도 + 좌측 사이드 패널 + 우측 드로어.
- 전형적인 AI 대시보드(보라 그라데이션·카드 그리드·알약 남발) 배제. 상세 토큰은 `SPEC.md` §3.

## 저장소 구성
```text
reference/genrank_tone_cobalt.html   ← 시각 정본 (Ink & Cobalt 시안)
reference/genrank_map_ui.html        ← 원본 프로토타입 (기본 톤, 구조·인터랙션 참고)
SPEC.md                              ← 구현 명세 (단일 기준)
CLAUDE.md                            ← Claude Code 지휘관 규칙
AGENTS.md                            ← Codex·에이전트 구현 규칙
.env.example                         ← 필요한 환경변수 이름만 (값 없음)
.gitignore
```

## 환경변수 (`.env.example` 참고 — 값은 절대 커밋하지 않는다)
| 이름 | 위치 | 설명 |
| --- | --- | --- |
| `GENRANK_API_KEY` | 서버 전용 | GenRank.com API v2 키 (`Authorization: Bearer`). 서버 API Route에서만 호출. |
| `KAKAO_REST_API_KEY` | 서버 전용 | 카카오 디벨로퍼스 REST API 키 (`Authorization: KakaoAK`). 로컬 검색 실시간 호출 전용. |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 브라우저(JS SDK) | 카카오맵 JavaScript 키. 비어 있으면 OSM/SVG 벡터 fallback 지도로 동작. |

- 카카오 디벨로퍼스 앱 `동네 AI 코스`(앱 ID `1704618`)에 카카오맵 API가 활성화되어 있고, JavaScript SDK 허용 도메인에 `http://localhost:3000`, `http://127.0.0.1:3000`이 등록되어 있다. 배포 시 배포 도메인을 허용 도메인에 추가한다.
- 로컬 실행: `.env.local`에 키를 주입하고 `npm run dev` (키가 없어도 빌드·테스트는 통과해야 한다 — SPEC §5 참고).

## 데이터 출처 및 원칙
- **GenRank.com API v2** — `https://www.genrank.com/api/v2` (한국 지수, `language=ko`). 화면 표시 시 **`출처: GenRank.com`** 문구 필수.
- **카카오 로컬 API · 카카오맵 JS SDK** — 카카오 디벨로퍼스 약관에 따라 **로컬 API 응답(좌표·상호·ID)은 저장·캐싱하지 않고 실시간 호출만** 사용한다. API 키는 서버에서만 사용한다.
- 실제 응답에 없는 값(별점·리뷰 수 등)은 표시하지 않는다.

## 공모전 제출 체크리스트 (GenRank.com 개발 트랙 2027 · 마감 2027-01-11 23:59 KST)
- [ ] 공개 배포 URL (로그아웃 상태에서 핵심 기능 동작)
- [ ] GitHub 공개 커밋 주소 (저장소 공개 전환 후)
- [ ] 공개 시연 영상 URL
- [ ] GenRank API v2 실연동 (서버 프록시 경유)
- [ ] 화면 내 `출처: GenRank.com` 표기
- [ ] API 키가 저장소·커밋·클라이언트 번들에 없음
- [ ] 배포 도메인을 카카오 JavaScript SDK 허용 도메인에 추가

## 로드맵 (확장 포인트)
- URL 기반 코스 공유 · 커스텀 스팟 추가 · 상세 AI 인용 출처 리포트 · 주간 변동 브리핑 — `SPEC.md` §6.

---
*참고: 이 저장소의 초기 스캐폴딩과 `SPEC.md`는 피클(황인성 님의 개인 AI 비서)이 작성했고, 이후 구현·업그레이드는 `Cloud-devbox` AI 팀이 이어받는다.*
