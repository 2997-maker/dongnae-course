'use client';

import { useEffect, useRef } from 'react';
import type { ChipsState } from '@/lib/types';
import type { SectorKey } from '@/lib/course/sectors';
import FilterChips from './FilterChips';
import { IconX } from './Icons';

type Props = {
  draft: ChipsState;
  onToggle: (sector: SectorKey, chipId: string) => void;
  onClear: () => void;
  onApply: () => void;
  onClose: () => void;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function selectedCount(chips: ChipsState): number {
  return chips.situation.length + chips.food.length + chips.hobby.length + chips.mood.length;
}

/**
 * Mobile taste filter sheet. Edits a draft copy of the chips and applies on `코스 적용`,
 * so closing without applying leaves the current course untouched.
 */
export default function FilterSheet({ draft, onToggle, onClear, onApply, onClose }: Props) {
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

  return (
    <>
      <div className="fsheet-backdrop on" onClick={onClose} aria-hidden="true" />
      <section ref={sheetRef} className="fsheet" role="dialog" aria-modal="true" aria-labelledby="filter-sheet-title">
        <div className="fsheet-grip" aria-hidden="true" />
        <header className="fsheet-head">
          <div className="fsheet-title">
            <h2 id="filter-sheet-title">취향 고르기</h2>
            <p>섹터마다 최대 2개까지 고를 수 있어요</p>
          </div>
          <button ref={closeRef} type="button" className="close-btn" onClick={onClose} aria-label="취향 필터 닫기">
            <IconX size={16} />
          </button>
        </header>
        <div className="fsheet-scroll">
          <FilterChips chips={draft} onToggle={onToggle} variant="sheet" />
        </div>
        <footer className="fsheet-foot">
          <button type="button" className="btn-ghost" onClick={onClear} disabled={count === 0}>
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
