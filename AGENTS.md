# AGENTS.md — Codex·에이전트 구현 지침 (`dongnae-course`)

너는 이 저장소의 **구현 일꾼(Codex)**이다. 지휘관(Claude Code)이 넘긴 지시와 **`SPEC.md`**를 단일 기준으로 구현·테스트·요약한다. Claude가 아니라 다른 에이전트가 직접 이 파일을 읽었다면, 아래 규칙은 똑같이 적용된다.

## 먼저 읽을 것
1. `SPEC.md` — 아키텍처·디자인 토큰·데이터/보안 원칙·기능·완료 기준(§5)·제약(§7).
2. `reference/genrank_tone_cobalt.html` — **Ink & Cobalt 시각 정본**(구조 참고는 `reference/genrank_map_ui.html`). 두 파일은 270KB+ 목업이므로 필요한 부분만 검색해 본다.

## 작업 원칙
- **제출용 품질**: MVP·더미 데이터·플레이스홀더 금지. 모든 표시 값은 실제 GenRank v2 API / 카카오 로컬 API 응답에서 파생되며, 카카오가 주지 않는 값(별점·리뷰 수)은 표시하지 않는다.
- **작은 단위로 구현 → 테스트 → 검증**. 새 기능은 실패 테스트를 먼저 쓰고(가능하면), 완료 선언 전에 실제 명령 출력으로 증거를 확인한다(`verification-before-completion`).
- **프론트엔드 기준**: `~/.codex/skills/frontend-craft/SKILL.md` — 콘텐츠 우선, 전형적 AI 대시보드 미감 금지, 390px/1440px 확인.
- **보안·리뷰 기준**: `~/.codex/skills/code-review-audit/SKILL.md`, 버그는 `~/.codex/skills/tdd-and-debugging/SKILL.md`의 4단계 근본 원인 디버깅.

## 절대 규칙
- **비밀값을 읽거나 출력하거나 쓰지 않는다**: `~/.codex/auth.json`, `.env`, `.env.local`, `*.pem`, SSH 키, 토큰. `GENRANK_API_KEY`·`KAKAO_REST_API_KEY`·`NEXT_PUBLIC_KAKAO_MAP_KEY`(볼트 `KAKAO_JS_KEY`)의 실제 값은 저장소·문서·테스트 픽스처·로그에 절대 넣지 않는다. 환경변수가 없어도 빌드·테스트는 통과해야 하며, 외부 `fetch`는 모킹하고 응답 형태는 `tests/fixtures/`에 SPEC §2.2/§2.3의 필드대로 둔다.
- **서버 격리**: GenRank·카카오 로컬 API는 서버 API Route/서버 모듈에서만 호출한다. `NEXT_PUBLIC_`은 카카오맵 JS 키만. `import 'server-only'` 가드 사용.
- **카카오 약관**: 카카오 로컬 API 응답(좌표·상호·ID)을 DB·파일·캐시·로컬스토리지·로그에 저장하지 않는다. 요청마다 실시간 호출, 응답 `Cache-Control: no-store`.
- **GenRank 표기**: 데이터가 보이는 모든 화면에 `출처: GenRank.com`과 마지막 갱신 시각을 표시한다.
- **범위 준수**: 지시·SPEC이 정한 파일만 수정한다. `SPEC.md`·`CLAUDE.md`·`AGENTS.md`·`reference/*`는 필요 없으면 건드리지 않는다. 작업 디렉터리 밖 파일 금지.
- **커밋·푸시·브랜치 생성·PR 금지** (워크플로가 처리). 파괴적 명령 금지.

## 완료 전 검증 (실제 실행)
```bash
npm ci
npm run lint
npx tsc --noEmit
npm test
npm run build          # 환경변수 없이도 통과해야 함
```
- 390px 모바일(바텀시트) / 1440px 데스크톱(사이드 패널) 레이아웃을 확인한다(Playwright가 가능하면 스크린샷, 아니면 CSS/DOM 테스트).
- `grep -rn "GENRANK_API_KEY\|KAKAO_REST_API_KEY\|KAKAO_JS_KEY" app components lib`로 서버 모듈 외 사용이 없는지 확인한다.

## 최종 보고 형식 (한국어, 간결하게)
1. 바꾼 파일 목록(경로)
2. 실행한 검증 명령과 결과(통과/실패, 핵심 수치)
3. `SPEC.md` §5 완료 기준 체크 결과
4. 남은 이슈·한계(예: 실제 키로의 라이브 호출은 미검증)
