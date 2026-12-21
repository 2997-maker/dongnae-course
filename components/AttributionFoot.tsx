'use client';

import { useEffect, useRef, useState } from 'react';
import { formatUpdatedAt } from '@/lib/format';
import { IconInfo } from './Icons';

const DEFAULT_NOTES = [
  '도보 시간은 직선거리 × 1.25 ÷ 75m/분(약 4.5km/h)으로 계산한 추정치예요.',
  '허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.',
  '장소·지도 정보는 카카오 로컬 실시간 응답이며 어디에도 저장하지 않아요.',
];

/**
 * Thin one-line attribution footer: `출처: GenRank.com` + last-updated time, plus an (i) popover
 * that holds the calculation/heuristic notes instead of leaving them permanently on screen.
 */
export default function AttributionFoot({ updatedAt, className = '' }: { updatedAt: string | null; className?: string }) {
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

  return (
    <div className={`attr-foot${className ? ` ${className}` : ''}`} ref={rootRef}>
      <span className="foot-src">출처: GenRank.com</span>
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
