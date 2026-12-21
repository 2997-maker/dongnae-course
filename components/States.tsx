'use client';

import type { HealthResponse } from '@/lib/types';
import type { ApiRequestError } from '@/lib/client/api';
import { IconCheck, IconX } from './Icons';

export function Skeleton() {
  return (
    <div className="skeleton" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div className="sk-row" key={row}>
          <span className="sk-circle" />
          <div className="sk-lines">
            <span className="sk-line w60" />
            <span className="sk-line w80" />
            <span className="sk-line w40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SetupNotice({ health, compact = false }: { health: HealthResponse; compact?: boolean }) {
  const items = [
    { name: 'GENRANK_API_KEY', ok: health.genrank, required: true, hint: 'GenRank v2 서버 호출' },
    { name: 'KAKAO_REST_API_KEY', ok: health.kakaoLocal, required: true, hint: '카카오 로컬 실시간 검색' },
    { name: 'NEXT_PUBLIC_KAKAO_MAP_KEY', ok: health.kakaoMap, required: false, hint: '카카오맵 JS SDK (없으면 간이 지도)' },
  ];
  return (
    <div className="state-card setup" role="status">
      <h3>서버 환경변수 GENRANK_API_KEY / KAKAO_REST_API_KEY가 설정되지 않았습니다</h3>
      {compact ? null : (
        <p>검증되지 않은 가짜 데이터로 대체하지 않습니다. 아래 변수를 서버 환경에 설정한 뒤 다시 시도해 주세요.</p>
      )}
      <ul className="setup-list">
        {items.map((item) => (
          <li key={item.name}>
            <span className={item.ok ? 'ok' : item.required ? 'miss' : ''}>
              {item.ok ? <IconCheck size={13} /> : <IconX size={13} />}
            </span>
            <code>{item.name}</code>
            <span>{item.ok ? '설정됨' : item.required ? '미설정' : '선택'}</span>
            <span className="sr-only">{item.hint}</span>
          </li>
        ))}
      </ul>
      <p>로컬에서는 <code>.env.local</code>에 키를 넣고 서버를 다시 시작하세요. (자세한 내용은 README.md)</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiRequestError | null; onRetry: () => void }) {
  const retryAfter = error?.retryAfter;
  return (
    <div className="state-card error" role="alert">
      <h3>{error?.code === 'RATE_LIMITED' || error?.code === 'QUOTA_EXCEEDED' ? 'GenRank 갱신 한도에 도달했어요' : '코스를 불러오지 못했어요'}</h3>
      <p>{error?.message ?? '잠시 후 다시 시도해 주세요.'}</p>
      {retryAfter ? <p>약 {retryAfter}초 후에 다시 시도할 수 있어요. 한도가 소진되면 캐시된 결과를 보여드려요.</p> : null}
      <div className="state-actions">
        <button type="button" className="btn-ghost btn-small" onClick={onRetry}>다시 시도</button>
      </div>
    </div>
  );
}

export function EmptyState({ onClearChips }: { onClearChips?: () => void }) {
  return (
    <div className="state-card" role="status">
      <h3>이 조합의 후보가 없어요</h3>
      <p>선택한 칩을 줄이거나 다른 지역을 골라 보세요. AI 지수 데이터가 없는 섹터는 지도 실시간 후보만 사용해요.</p>
      {onClearChips ? (
        <div className="state-actions">
          <button type="button" className="btn-ghost btn-small" onClick={onClearChips}>칩 모두 해제</button>
        </div>
      ) : null}
    </div>
  );
}
