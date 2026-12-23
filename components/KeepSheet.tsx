'use client';

import { useEffect } from 'react';
import StoreRow, { type RowStore } from './StoreRow';
import { keepCounts, savedStores, visitedStores, type KeepState, type KeptStore } from '@/lib/anboin/keep';

type Props = {
  state: KeepState;
  week: string;
  nModels: number;
  onClose: () => void;
  onToggleSaved: (store: RowStore) => void;
  onToggleVisited: (store: RowStore) => void;
  onShowOnMap: (store: RowStore) => void;
  onShare: (store: RowStore) => void;
};

function keptToRow(item: KeptStore, fallbackWeek: string): RowStore {
  return {
    id: item.id,
    name: item.name,
    cat: item.cat,
    type: item.type,
    kind: item.kind,
    week: item.week || fallbackWeek,
    area: item.area ?? null,
    models: item.models,
    rank: item.rank ?? null,
    entityId: item.entityId ?? null,
    lat: item.lat,
    lng: item.lng,
  };
}

export default function KeepSheet({
  state,
  week,
  nModels,
  onClose,
  onToggleSaved,
  onToggleVisited,
  onShowOnMap,
  onShare,
}: Props) {
  const saved = savedStores(state);
  const visited = visitedStores(state);
  const counts = keepCounts(state);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('ab-lock');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('ab-lock');
    };
  }, [onClose]);

  return (
    <div className="ab-modal ab-keep-modal" role="dialog" aria-modal="true" aria-labelledby="ab-keep-title" onClick={onClose}>
      <div className="ab-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="ab-modal-head">
          <div>
            <h2 id="ab-keep-title">저장한 가게</h2>
            <p className="ab-keep-counts" aria-live="polite">
              저장 {counts.saved} · 방문 {counts.visited}
            </p>
          </div>
          <button type="button" className="ab-sheet-close" aria-label="닫기" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.5 2.5 L13.5 13.5 M13.5 2.5 L2.5 13.5" stroke="#161616" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="ab-modal-body ab-keep-body">
          <section>
            <h3>저장</h3>
            {saved.length === 0 ? (
              <p className="ab-keep-empty">아직 저장한 가게가 없어요. 가게 이름 옆 「저장」을 누르면 여기에 모입니다.</p>
            ) : (
              <ul className="ab-rows">
                {saved.map((item) => (
                  <StoreRow
                    key={`saved-${item.id}`}
                    store={keptToRow(item, week)}
                    nModels={nModels}
                    saved
                    visited={Boolean(item.visitedAt)}
                    onToggleSaved={onToggleSaved}
                    onToggleVisited={onToggleVisited}
                    onShowOnMap={onShowOnMap}
                    onShare={onShare}
                  />
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3>가봤어요</h3>
            {visited.length === 0 ? (
              <p className="ab-keep-empty">가 본 가게에 「가봤어요」 도장을 찍으면 여기에 쌓입니다.</p>
            ) : (
              <ul className="ab-rows">
                {visited.map((item) => (
                  <StoreRow
                    key={`visited-${item.id}`}
                    store={keptToRow(item, week)}
                    nModels={nModels}
                    saved={Boolean(item.savedAt)}
                    visited
                    onToggleSaved={onToggleSaved}
                    onToggleVisited={onToggleVisited}
                    onShowOnMap={onShowOnMap}
                    onShare={onShare}
                  />
                ))}
              </ul>
            )}
          </section>

          <p className="ab-keep-note">
            저장할 때의 측정 주를 함께 남깁니다. 없는 주간 변동 수치는 지어내지 않고, 다음 주 GenRank 측정이 반영되면 AI가 이
            가게를 부르기 시작했는지 비교할 목록으로 이어 씁니다. (현재 측정 주 {week}주 · {nModels}개 모델)
          </p>
        </div>
      </div>
    </div>
  );
}
