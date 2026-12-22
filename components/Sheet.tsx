'use client';

import { useCallback, useEffect, useRef, type ReactNode } from 'react';

type Props = {
  head: ReactNode;
  foot?: ReactNode;
  children: ReactNode;
};

/** Snap points: a low peek (map stays ~70% visible), half, and near-full. */
function snapPoints() {
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const peek = Math.max(196, Math.round(vh * 0.30));
  const half = Math.round(vh * 0.48);
  const full = Math.round(vh * 0.88);
  return [peek, half, full];
}

/** Draggable bottom sheet (mobile): peek / half / full snap points. */
export default function Sheet({ head, foot, children }: Props) {
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const applyHeight = useCallback((height: number) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.height = `${height}px`;
    document.documentElement.style.setProperty('--sheet-h', `${height}px`);
  }, []);

  useEffect(() => {
    const points = snapPoints();
    applyHeight(points[0]);
    const onResize = () => {
      const el = sheetRef.current;
      if (!el) return;
      const current = el.getBoundingClientRect().height;
      const next = snapPoints().reduce((best, point) => (Math.abs(point - current) < Math.abs(best - current) ? point : best));
      applyHeight(next);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyHeight]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = sheetRef.current;
    if (!el) return;
    dragRef.current = { startY: event.clientY, startHeight: el.getBoundingClientRect().height };
    el.classList.add('dragging');
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const [peek, , full] = snapPoints();
    const next = Math.min(full + 20, Math.max(peek - 40, drag.startHeight - (event.clientY - drag.startY)));
    applyHeight(next);
  };
  const onPointerUp = () => {
    const el = sheetRef.current;
    if (!el || !dragRef.current) return;
    dragRef.current = null;
    el.classList.remove('dragging');
    const height = el.getBoundingClientRect().height;
    const points = snapPoints();
    const next = points.reduce((best, point) => (Math.abs(point - height) < Math.abs(best - height) ? point : best));
    applyHeight(next);
  };

  return (
    <section ref={sheetRef} className="sheet" aria-label="코스 목록">
      <div
        className="sheet-grab"
        role="button"
        aria-label="목록 시트 높이 조절 (위·아래 화살표)"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={(event) => {
          const el = sheetRef.current;
          if (!el) return;
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const points = snapPoints();
            const height = el.getBoundingClientRect().height;
            const index = points.reduce((best, point, i) => (Math.abs(point - height) < Math.abs(points[best] - height) ? i : best), 0);
            const nextIndex = Math.min(points.length - 1, Math.max(0, index + (event.key === 'ArrowUp' ? 1 : -1)));
            applyHeight(points[nextIndex]);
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
