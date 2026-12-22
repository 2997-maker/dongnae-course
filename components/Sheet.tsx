'use client';

import { useCallback, useEffect, useRef, type ReactNode } from 'react';

type Props = {
  head: ReactNode;
  foot?: ReactNode;
  children: ReactNode;
};

/** Snap points: a compact peek (map stays ~56–60% visible), half, and near-full. */
function snapPoints() {
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const peek = Math.max(232, Math.round(vh * 0.32));
  const half = Math.round(vh * 0.56);
  const full = Math.round(vh * 0.88);
  return [peek, half, full];
}

function nearestIndex(points: number[], height: number): number {
  return points.reduce((best, point, i) => (Math.abs(point - height) < Math.abs(points[best] - height) ? i : best), 0);
}

/** Draggable bottom sheet (mobile): peek / half / full snap points. */
export default function Sheet({ head, foot, children }: Props) {
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const movedRef = useRef(false);

  const applyHeight = useCallback((height: number, notify = false) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.height = `${height}px`;
    document.documentElement.style.setProperty('--sheet-h', `${height}px`);
    if (notify) window.dispatchEvent(new CustomEvent('nagangime:layout'));
  }, []);

  useEffect(() => {
    const points = snapPoints();
    applyHeight(points[0], true);
    const onResize = () => {
      const el = sheetRef.current;
      if (!el) return;
      const current = el.getBoundingClientRect().height;
      applyHeight(snapPoints()[nearestIndex(snapPoints(), current)], true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyHeight]);

  const snapTo = useCallback((index: number) => {
    const points = snapPoints();
    applyHeight(points[Math.min(points.length - 1, Math.max(0, index))], true);
  }, [applyHeight]);

  const currentIndex = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return 0;
    return nearestIndex(snapPoints(), el.getBoundingClientRect().height);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = sheetRef.current;
    if (!el) return;
    dragRef.current = { startY: event.clientY, startHeight: el.getBoundingClientRect().height };
    movedRef.current = false;
    el.classList.add('dragging');
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = event.clientY - drag.startY;
    if (Math.abs(delta) > 4) movedRef.current = true;
    const [peek, , full] = snapPoints();
    const next = Math.min(full + 20, Math.max(peek - 40, drag.startHeight - delta));
    applyHeight(next, false);
  };
  const onPointerUp = () => {
    const el = sheetRef.current;
    if (!el || !dragRef.current) return;
    dragRef.current = null;
    el.classList.remove('dragging');
    const height = el.getBoundingClientRect().height;
    const points = snapPoints();
    applyHeight(points[nearestIndex(points, height)], true);
  };

  const advance = () => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    const points = snapPoints();
    const index = currentIndex();
    snapTo(index >= points.length - 1 ? 0 : index + 1);
  };

  return (
    <section ref={sheetRef} className="sheet" aria-label="코스 목록">
      <div
        className="sheet-grab"
        role="button"
        aria-label="목록 시트 높이 조절 (탭하거나 위·아래 화살표)"
        tabIndex={0}
        onClick={advance}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            snapTo(currentIndex() + (event.key === 'ArrowUp' ? 1 : -1));
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            advance();
          }
        }}
      >
        <div className="grip" />
      </div>
      <div className="sheet-head">{head}</div>
      {children}
      {foot ? <div className="sheet-foot">{foot}</div> : null}
    </section>
  );
}
