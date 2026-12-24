'use client';

import Link from 'next/link';
import { genrankEntityUrl, kakaoPlaceUrl } from '@/lib/links';
import { placePath } from '@/lib/anboin/place';
import { keepStatusLine, type KeptStore } from '@/lib/anboin/keep';
import type { Kind } from '@/lib/anboin/types';

export type RowStore = {
  id: string;
  name: string;
  cat: string;
  type: 'ai' | 'fog';
  kind: Kind;
  week: string;
  area?: string | null;
  models?: number;
  rank?: number | null;
  entityId?: string | null;
  lat?: number;
  lng?: number;
  /** 화면 중심·역까지 거리(m) */
  dist?: number;
  nearest?: { name: string; dist: number } | null;
};

export function rowToKept(store: RowStore): KeptStore {
  return {
    id: store.id,
    name: store.name,
    cat: store.cat,
    type: store.type,
    kind: store.kind,
    week: store.week,
    area: store.area ?? null,
    models: store.models,
    rank: store.rank ?? null,
    entityId: store.entityId ?? null,
    lat: store.lat,
    lng: store.lng,
  };
}

type Props = {
  store: RowStore;
  nModels: number;
  saved: boolean;
  visited: boolean;
  /** 저장된 항목의 상태 문구(측정 주 기준) — 저장 목록·시트에서 보여 준다 */
  showStatus?: boolean;
  onToggleSaved: (store: RowStore) => void;
  onToggleVisited: (store: RowStore) => void;
  onShowOnMap?: (store: RowStore) => void;
  onShare?: (store: RowStore) => void;
};

export default function StoreRow({
  store,
  nModels,
  saved,
  visited,
  showStatus = true,
  onToggleSaved,
  onToggleVisited,
  onShowOnMap,
  onShare,
}: Props) {
  const meta =
    store.type === 'ai'
      ? `${store.cat || '가게'} · ${nModels}개 모델 중 ${store.models ?? 0}곳 언급${store.rank ? ` · 최고 ${store.rank}위` : ''}`
      : `${store.cat || '가게'} · AI ${nModels}개 모델 언급 0회${
          store.nearest ? ` · 가장 가까운 AI ${store.nearest.name} ${store.nearest.dist}m` : ''
        }${typeof store.dist === 'number' ? ` · 역 ${store.dist}m` : ''}`;

  const status = keepStatusLine(rowToKept(store));
  const canShowMap = Boolean(onShowOnMap && typeof store.lat === 'number' && typeof store.lng === 'number');

  return (
    <li className="ab-row" data-type={store.type} data-saved={saved ? 'true' : 'false'}>
      <div className="ab-row-main">
        <p className="ab-row-name">{store.name}</p>
        <p className="ab-row-meta">{meta}</p>
        <div className="ab-row-acts">
          <Link className="ab-ul ab-ul-strong" href={placePath(store.id)}>
            상세 <span aria-hidden="true">↗</span>
          </Link>
          {store.type === 'ai' && store.entityId && (
            <a className="ab-ul ab-ul-strong" href={genrankEntityUrl(store.entityId)} target="_blank" rel="noopener noreferrer">
              GenRank 원문 <span aria-hidden="true">↗</span>
            </a>
          )}
          <a className="ab-ul" href={kakaoPlaceUrl(store.id)} target="_blank" rel="noopener noreferrer">
            카카오맵 <span aria-hidden="true">↗</span>
          </a>
          <button
            type="button"
            className="ab-ul ab-ul-btn"
            aria-pressed={saved}
            aria-label={`${store.name} ${saved ? '저장 해제' : '저장'}`}
            onClick={() => onToggleSaved(store)}
          >
            {saved ? '저장됨' : '저장'}
          </button>
          <button
            type="button"
            className="ab-ul ab-ul-btn"
            aria-pressed={visited}
            aria-label={`${store.name} ${visited ? '가봤어요 해제' : '가봤어요'}`}
            onClick={() => onToggleVisited(store)}
          >
            {visited ? '가봤어요 ✓' : '가봤어요'}
          </button>
          {onShare && (
            <button
              type="button"
              className="ab-ul ab-ul-btn"
              aria-label={`${store.name} 공유 링크 복사`}
              onClick={() => onShare(store)}
            >
              공유
            </button>
          )}
          {canShowMap && (
            <button
              type="button"
              className="ab-ul ab-ul-btn"
              aria-label={`${store.name} 지도에서 보기`}
              onClick={() => onShowOnMap?.(store)}
            >
              지도에서 보기
            </button>
          )}
        </div>
        {showStatus && saved && store.type === 'fog' && <p className="ab-row-status">{status}</p>}
        {showStatus && saved && store.type === 'ai' && <p className="ab-row-status">{status}</p>}
      </div>
    </li>
  );
}
