'use client';

import { useEffect, useRef, useState } from 'react';
import {
  KEEP_STORAGE_KEY,
  copyText,
  emptyKeep,
  isSaved,
  isVisited,
  keepStatusLine,
  parseKeep,
  serializeKeep,
  toggleSaved,
  toggleVisited,
  type KeepState,
  type KeptStore,
} from '@/lib/anboin/keep';
import type { Kind } from '@/lib/anboin/types';

export type PlaceActionTarget = {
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
};

function toKept(place: PlaceActionTarget): KeptStore {
  return {
    id: place.id,
    name: place.name,
    cat: place.cat,
    type: place.type,
    kind: place.kind,
    week: place.week,
    area: place.area ?? null,
    models: place.models,
    rank: place.rank ?? null,
    entityId: place.entityId ?? null,
    lat: place.lat,
    lng: place.lng,
  };
}

/** 가게 개별 페이지(/place/[id]) 전용 — 저장 · 가봤어요(지도와 같은 localStorage) · 공유 링크 복사 */
export default function PlaceActions({ place }: { place: PlaceActionTarget }) {
  const [keep, setKeep] = useState<KeepState>(() => emptyKeep());
  const loadedRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      setKeep(parseKeep(window.localStorage.getItem(KEEP_STORAGE_KEY)));
    } catch {
      /* storage unavailable */
    }
    loadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      window.localStorage.setItem(KEEP_STORAGE_KEY, serializeKeep(keep));
    } catch {
      /* storage unavailable */
    }
  }, [keep]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const saved = isSaved(keep, place.id);
  const visited = isVisited(keep, place.id);

  const onToggleSaved = () => {
    const was = isSaved(keep, place.id);
    setKeep(toggleSaved(keep, toKept(place)));
    setToast(was ? `${place.name} 저장을 해제했어요` : `${place.name} 저장했어요 — 지도와 같은 목록에 모입니다`);
  };

  const onToggleVisited = () => {
    const was = isVisited(keep, place.id);
    setKeep(toggleVisited(keep, toKept(place)));
    setToast(was ? `${place.name} 가봤어요를 해제했어요` : `${place.name} 가봤어요 ✓`);
  };

  const onShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const ok = await copyText(url);
    setToast(ok ? '이 가게의 공유 링크를 복사했어요' : '링크를 복사하지 못했어요 — 주소창의 주소를 복사해 주세요');
  };

  return (
    <div className="pl-actions">
      <div className="pl-action-row">
        <button type="button" className="pl-btn pl-btn-primary" aria-pressed={saved} onClick={onToggleSaved}>
          {saved ? '저장됨' : '저장'}
        </button>
        <button type="button" className="pl-btn" aria-pressed={visited} onClick={onToggleVisited}>
          {visited ? '가봤어요 ✓' : '가봤어요'}
        </button>
        <button type="button" className="pl-btn" onClick={onShare}>
          공유 링크 복사
        </button>
      </div>
      {toast && (
        <p className="pl-toast" role="status">
          {toast}
        </p>
      )}
      {saved && <p className="pl-status">{keepStatusLine(toKept(place))}</p>}
    </div>
  );
}
