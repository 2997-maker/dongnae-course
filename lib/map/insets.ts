export type MapInsets = { top: number; right: number; bottom: number; left: number };

/**
 * Measures how much of the full-screen map is covered by floating UI so `fitBounds` can center
 * the course inside the visible area (desktop left panel / mobile top bar + bottom sheet).
 * Values include a little breathing room and space for a pin bubble above the topmost pin.
 */
export function measureMapInsets(container: HTMLElement): MapInsets {
  const rect = container.getBoundingClientRect();
  const width = rect.width || (typeof window === 'undefined' ? 1440 : window.innerWidth);
  const height = rect.height || (typeof window === 'undefined' ? 900 : window.innerHeight);
  if (typeof document === 'undefined') return { top: 24, right: 24, bottom: 24, left: 24 };

  if (width >= 1024) {
    const panel = document.querySelector<HTMLElement>('.panel');
    const panelRight = panel ? panel.getBoundingClientRect().right - rect.left : 0;
    // 100px side insets keep a centered speech bubble (max 190px wide) clear of the panel and screen edge.
    return {
      top: 80,
      right: 104,
      bottom: 28,
      left: Math.max(0, panelRight) + 100,
    };
  }

  const topBar = document.querySelector<HTMLElement>('.m-top');
  const sheet = document.querySelector<HTMLElement>('.sheet');
  const topBarBottom = topBar ? topBar.getBoundingClientRect().bottom - rect.top : 0;
  const sheetTop = sheet ? sheet.getBoundingClientRect().top - rect.top : height * 0.7;
  const bottom = Math.max(0, height - sheetTop) + 14;
  // 56px above the top bar leaves room for the selected pin's speech bubble.
  const top = Math.max(0, topBarBottom) + 56;
  // Horizontal inset keeps a centered bubble (max 132px wide on mobile) inside the viewport.
  const side = Math.min(84, Math.max(68, Math.round(width * 0.17)));
  return { top, right: side, bottom, left: side };
}
