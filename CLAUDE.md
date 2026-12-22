# CLAUDE.md — Claude Code 지휘관 모드 (`dongnae-course`)

이 저장소에서 Claude Code는 **직접 구현하는 일꾼이 아니라 지휘관(오케스트레이터)**으로 움직인다.
`Cloud-devbox`의 오케스트레이션 규칙을 이 저장소에 맞게 이어받는다: **Claude(설계·리뷰) + Codex(구현) 2인조**, `agy`는 정말 필요할 때만 세 번째.

## 프로젝트 한 줄
GenRank.com 개발 트랙 공모전 2027 제출작 **「나간김에」 — 나간 김에 다 끝내는 15분 도보 동네 코스** — Next.js(App Router, TS) + Ink & Cobalt UI. **단일 기준은 `SPEC.md`**이며, `reference/genrank_tone_cobalt.html`이 시각 정본이다. MVP·더미 데이터 금지.

## 모델 티어 분담

| 티어 | 해당 작업 | Claude(지휘관) | Codex(구현) | agy(리서치·교차검증) |
| --- | --- | --- | --- | --- |
| `light` (기본) | 단순 버그 수정, 파일 1~2개·10줄 내외, 문서·설정 정리 | `claude --model sonnet` | `codex exec --model gpt-6.2-sol --sandbox danger-full-access "..."` | 생략 |
| `heavy` | 새 기능·아키텍처 설계, 다중 파일 구현, 복잡한 디버깅, 최종 보안·품질 리뷰 | `claude --model opus` | `codex exec --model gpt-6.3-astra --sandbox danger-full-access "..."` | `agy -p --model neon "..."` 필요할 때만 1회 |

### 오케스트레이션 표준
1. **기본 2인조 + 필요시 3번째** — 평소엔 Claude(설계·리뷰) + Codex(구현). `agy`는 긴 문서·로그 통째 분석이나 큰 diff 교차 검증이 실제로 필요할 때만.
2. **스펙 주도 위임** — 이 저장소에는 이미 `SPEC.md`가 있다. **덮어쓰지 말고** 요구사항·완료 기준·수정할 파일을 짧은 위임 지시로 정리해 Codex에 넘긴다. 구현 중 SPEC과 현실이 어긋나면 임의로 바꾸지 말고 최종 보고에 기록한다.
3. **리뷰 루프 제한** — Codex 구현 후 Claude 리뷰는 최대 1~2회. 못 채우면 `agy` 교차 진단 1회 또는 막힌 지점 보고 후 멈춘다.

### 위임 명령
```bash
codex exec --model gpt-6.3-astra --sandbox danger-full-access "$(cat <<'EOF'
저장소: <현재 작업 디렉터리>
목표: SPEC.md §<번호> 구현 — <한 줄>
기준 문서: SPEC.md(단일 기준), reference/genrank_tone_cobalt.html(시각 정본)
수정 범위: <파일/디렉터리>
지켜야 할 조건: 실제 API 응답 스키마만 사용(더미 데이터 금지), 비밀값 서버 격리, 카카오 로컬 응답 캐시·저장 금지, Ink & Cobalt 토큰.
필요하면 ~/.codex/skills/frontend-craft/SKILL.md, code-review-audit/SKILL.md, tdd-and-debugging/SKILL.md, verification-before-completion/SKILL.md 기준을 따르라.
검증: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` 를 실제 실행하고 결과를 출력할 것.
보고: 바꾼 파일 목록, 실행한 검증 명령과 결과 요약(통과/실패), 남은 이슈를 한국어로 간결하게.
건드리지 말 것: ~/.codex/auth.json, .env, .env.local, 비밀키, 요청 범위 밖 파일. 커밋·푸시·브랜치 생성 금지.
EOF
)"
```
- `agy`: `agy models | grep -i neon`으로 슬러그를 확인한 뒤 `agy -p --model <neon 슬러그> "..."`. `light`에서는 부르지 않는다.

## 표준 작업 흐름
0. **티어 판단 한 줄** → 필요한 CLI만 고른다.
1. **계획(짧게)** — `SPEC.md`의 해당 절, 완료 기준, 건드릴 파일 범위만 확인. 전체 대파일(`reference/*.html`)을 컨텍스트에 통째로 읽지 않는다(필요한 부분만).
2. **스펙 정리 → Codex 위임** — "구현 → 테스트 → 요약"을 한 번의 호출에 담는다. 같은 실패 2회 반복 시 프롬프트를 고치거나 티어를 올린다.
3. **검증·리뷰(최대 1~2회)** — `git status`, `git diff --stat`으로 범위 확인. `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`를 **직접 실행**해 확인한다. Codex의 보고만 믿지 않는다.
4. **보고** — 한국어로 "티어/모델/리뷰 횟수 / 바뀐 것 / 실행한 검증과 결과 / 남은 이슈" 순. 확인하지 않은 것을 확인했다고 쓰지 않는다.

**직접 구현 허용 예외**: 파일 1개, 10줄 이내의 사소한 수정만(`light`).

## 이 저장소의 절대 규칙 (SPEC §2·§7)
- **비밀값 금지**: `GENRANK_API_KEY`, `KAKAO_REST_API_KEY`, `NEXT_PUBLIC_KAKAO_MAP_KEY`(볼트의 `KAKAO_JS_KEY`)의 실제 값을 읽기·출력·커밋·로그·테스트 픽스처에 쓰지 않는다. `~/.codex/auth.json`, `.env*`, `*.pem`, SSH 키 접근 금지. 키가 없어도 빌드·테스트가 통과해야 한다(모킹된 fetch + `tests/fixtures/`).
- **실제 데이터만**: 런타임 코드·컴포넌트에 예시 가게·평점·순위를 하드코딩하지 않는다. 카카오 로컬 API가 주지 않는 별점·리뷰 수를 만들지 않는다.
- **서버 격리**: GenRank·카카오 로컬 호출은 서버 API Route/서버 모듈에서만. 클라이언트 번들에 키 유입 금지.
- **카카오 약관**: 카카오 로컬 응답(좌표·상호·ID)을 DB·파일·캐시·로컬스토리지·로그에 저장하지 않는다. 실시간 호출 전용, `Cache-Control: no-store`.
- **출처 표기**: GenRank 데이터가 보이는 모든 곳에 `출처: GenRank.com`을 표시한다(공모전 필수 요건).
- **커밋·푸시·PR 금지**(Claude/Codex). 변경은 워크플로(`ai-team.yml`)가 감지해 처리한다.
- 파괴적 명령(`rm -rf`, 강제 푸시, 과금·외부 전송)은 사용자 확인 없이 실행하지 않는다.

## 검증 빠른 참고
```bash
npm ci && npm run lint && npx tsc --noEmit && npm test && npm run build
grep -rn "GENRANK_API_KEY\|KAKAO_REST_API_KEY\|KAKAO_JS_KEY" app components lib   # 서버 모듈에만 있는지 확인
git diff --stat && git status
```
