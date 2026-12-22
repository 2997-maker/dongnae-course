'use client';

import { useEffect, useRef, useState } from 'react';
import { formatUpdatedAt, formatWeekLabel } from '@/lib/format';
import { genrankLeafRegionUrl } from '@/lib/links';
import { IconInfo } from './Icons';

const DEFAULT_NOTES = [
  '도보 시간은 직선거리 × 1.25 ÷ 75m/분(약 4.5km/h)으로 계산한 추정치예요.',
  '추천 근거 분류는 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
  'AI 추천 반경에 장소가 적으면 카카오 지도 실시간 장소를 함께 묶어요.',
  '장소·지도 정보는 카카오 로컬 실시간 응답이며 어디에도 저장하지 않아요.',
];

type Props = {
  updatedAt: string | null;
  /** GenRank measurement week (`week_start`, e.g. `2026-12-20` → `2026-51 주`). */
  weekStart?: string | null;
  /** Current region slug + representative leaf for the GenRank.com source link. */
  regionSlug?: string | null;
  leaf?: string | null;
  className?: string;
};

/**
 * Thin one-line attribution footer: linked `출처: GenRank.com` + measurement week + last-updated
 * time, plus an (i) popover that holds the calculation/heuristic notes instead of leaving them on screen.
 */
export default function AttributionFoot({ updatedAt, weekStart = null, regionSlug = null, leaf = null, className = '' }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const weekLabel = formatWeekLabel(weekStart);
  const sourceHref = genrankLeafRegionUrl(leaf, regionSlug);

  return (
    <div className={`attr-foot${className ? ` ${className}` : ''}`} ref={rootRef}>
      <a className="foot-src" href={sourceHref} target="_blank" rel="noopener noreferrer" title="GenRank.com에서 AI 지수 보기">
        출처: GenRank.com
      </a>
      {weekLabel ? (
        <span className="foot-week" title={weekStart ? `측정 주 (${weekStart} 시작)` : '측정 주'}>
          {weekLabel} 측정
        </span>
      ) : null}
      <span className="foot-time">마지막 갱신 {formatUpdatedAt(updatedAt)}</span>
      <button
        type="button"
        className={`info-btn${open ? ' on' : ''}`}
        aria-label="안내 보기"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <IconInfo size={14} />
      </button>
      {open ? (
        <div className="info-pop" role="note">
          <ul>
            {DEFAULT_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
