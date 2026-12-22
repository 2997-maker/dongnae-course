'use client';

import { useEffect, useRef } from 'react';
import type { ChipsState } from '@/lib/types';
import type { SectorKey } from '@/lib/course/sectors';
import FilterChips from './FilterChips';
import PurposeBar from './PurposeBar';
import { IconX } from './Icons';

type Props = {
  draft: ChipsState;
  purpose: string | null;
  consensusOnly: boolean;
  onToggle: (sector: SectorKey, chipId: string) => void;
  onPurpose: (id: string | null) => void;
  onConsensus: (value: boolean) => void;
  onClear: () => void;
  onApply: () => void;
  onClose: () => void;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function selectedCount(chips: ChipsState): number {
  return chips.situation.length + chips.food.length + chips.hobby.length + chips.mood.length;
}

/**
 * Filter / options sheet — on mobile a bottom sheet, on desktop a right-side drawer.
 * Holds 「오늘 뭐 하러 나가세요?」 presets, 후보 범위 (전체 / AI 공통만) and 취향 chips as a draft;
 * `코스 적용` commits them together, closing without applying leaves the current course untouched.
 */
export default function FilterSheet({
  draft, purpose, consensusOnly, onToggle, onPurpose, onConsensus, onClear, onApply, onClose,
}: Props) {
  const sheetRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<Element | null>(null);

  useEffect(() => {
    restoreRef.current = document.activeElement;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = sheetRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('disabled'));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = restoreRef.current;
      if (target instanceof HTMLElement && document.contains(target)) target.focus();
    };
  }, [onClose]);

  const count = selectedCount(draft);
  const dirty = count > 0 || purpose !== null || consensusOnly;

  return (
    <>
      <div className="fsheet-backdrop on" onClick={onClose} aria-hidden="true" />
      <section ref={sheetRef} className="fsheet" role="dialog" aria-modal="true" aria-labelledby="filter-sheet-title">
        <div className="fsheet-grip" aria-hidden="true" />
        <header className="fsheet-head">
          <div className="fsheet-title">
            <h2 id="filter-sheet-title">필터</h2>
            <p>고른 조건으로 코스를 다시 짭니다</p>
          </div>
          <button ref={closeRef} type="button" className="close-btn" onClick={onClose} aria-label="필터 닫기">
            <IconX size={16} />
          </button>
        </header>
        <div className="fsheet-scroll">
          <section className="fsec" aria-label="목적">
            <PurposeBar value={purpose} onChange={onPurpose} />
          </section>
          <section className="fsec">
            <h3 className="fsec-title">후보 범위</h3>
            <div className="consensus-toggle" role="group" aria-label="후보 범위 선택">
              <button
                type="button"
                aria-pressed={!consensusOnly}
                className={`ct-btn${!consensusOnly ? ' on' : ''}`}
                onClick={() => onConsensus(false)}
              >
                전체 후보
              </button>
              <button
                type="button"
                aria-pressed={consensusOnly}
                className={`ct-btn${consensusOnly ? ' on' : ''}`}
                onClick={() => onConsensus(true)}
              >
                AI 공통만
              </button>
            </div>
          </section>
          <section className="fsec" aria-label="취향">
            <h3 className="fsec-title">취향</h3>
            <FilterChips chips={draft} onToggle={onToggle} variant="sheet" />
          </section>
        </div>
        <footer className="fsheet-foot">
          <button type="button" className="btn-ghost" onClick={onClear} disabled={!dirty}>
            초기화
          </button>
          <button type="button" className="btn-primary" onClick={onApply}>
            코스 적용
          </button>
        </footer>
      </section>
    </>
  );
}
