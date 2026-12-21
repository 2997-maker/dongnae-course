import type { MapHandle, MapPin, MapProvider, MapViewState } from './types';
import { measureMapInsets } from './insets';

const SVG_NS = 'http://www.w3.org/2000/svg';
const METERS_PER_DEG_LAT = 110_540;
const METERS_PER_DEG_LNG = 111_320;

type View = { tx: number; ty: number; scale: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  return element;
}

function text(tag: 'div', className: string, content?: string): HTMLDivElement;
function text(tag: 'span', className: string, content?: string): HTMLSpanElement;
function text(tag: 'b', className: string, content?: string): HTMLElement;
function text(tag: 'button', className: string, content?: string): HTMLButtonElement;
function text(tag: 'span' | 'b' | 'div' | 'button', className: string, content?: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

/**
 * Dependency-free vector fallback map. Used when the Kakao Maps JS SDK is unavailable
 * (missing key, blocked domain, offline). Positions are projected from real lat/lng returned
 * by GenRank/Kakao responses — nothing is cached or stored.
 */
export function createSvgProvider(): MapProvider {
  return {
    id: 'svg',
    isAvailable: () => true,
    mount(container, initialState, onSelect) {
      return new Promise<MapHandle>((resolve) => {
        const root = text('div', 'svgmap');
        root.setAttribute('role', 'application');
        root.setAttribute('aria-label', '코스 지도 (간이 벡터 지도)');

        const background = svg('svg', { class: 'svgmap-bg', 'aria-hidden': 'true' });
        const defs = svg('defs');
        defs.innerHTML =
          '<pattern id="svgmap-dots" width="22" height="22" patternUnits="userSpaceOnUse">' +
          '<circle cx="1.5" cy="1.5" r="1.1" fill="#DCE2EA"/></pattern>';
        background.appendChild(defs);
        const bgRect = svg('rect', { width: '100%', height: '100%', fill: '#F4F5F7' });
        background.appendChild(bgRect);
        const dotRect = svg('rect', { width: '100%', height: '100%', fill: 'url(#svgmap-dots)', opacity: 0.9 });
        background.appendChild(dotRect);

        const routeSvg = svg('svg', { class: 'svgmap-route', 'aria-hidden': 'true' });
        const casing = svg('polyline', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.94 });
        const line = svg('polyline', { fill: 'none', stroke: '#2563EB', 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        routeSvg.append(casing, line);

        const layer = text('div', 'svgmap-layer');
        const anchorEl = text('div', 'manchor');
        const anchorDot = text('span', 'manchor-dot');
        anchorEl.append(anchorDot);
        anchorEl.hidden = true;

        const scaleEl = text('div', 'svgmap-scale');
        const scaleBar = text('span', 'svgmap-scale-bar');
        const scaleText = text('span', 'svgmap-scale-text');
        scaleEl.append(scaleBar, scaleText);

        const note = text('div', 'svgmap-note', '간이 벡터 지도 · 카카오 지도 미연결');

        root.append(background, routeSvg, layer, anchorEl, scaleEl, note);
        container.appendChild(root);

        let state: MapViewState = initialState;
        let width = root.clientWidth || 1024;
        let height = root.clientHeight || 768;
        let origin = { lat: 37.53, lng: 127.12 };
        let view: View = { tx: 0, ty: 0, scale: 0.08 };
        let fitScale = 0.08;
        let lastKey = '';
        let pinEls = new Map<string, HTMLButtonElement>();
        let focusEl: HTMLButtonElement | null = null;

        const project = (lat: number, lng: number) => ({
          x: (lng - origin.lng) * METERS_PER_DEG_LNG * Math.cos((origin.lat * Math.PI) / 180),
          y: -(lat - origin.lat) * METERS_PER_DEG_LAT,
        });
        const toScreen = (lat: number, lng: number) => {
          const point = project(lat, lng);
          return { x: (point.x - view.tx) * view.scale + width / 2, y: (point.y - view.ty) * view.scale + height / 2 };
        };

        const measure = () => {
          width = root.clientWidth || width;
          height = root.clientHeight || height;
          background.setAttribute('viewBox', `0 0 ${width} ${height}`);
          routeSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        };

        const fit = (animate = false) => {
          measure();
          const points: { lat: number; lng: number }[] = [];
          if (state.anchor) points.push(state.anchor);
          for (const pin of state.pins) points.push(pin);
          if (!points.length) points.push(origin);
          origin = { lat: state.anchor?.lat ?? points[0].lat, lng: state.anchor?.lng ?? points[0].lng };
          const projected = points.map((point) => project(point.lat, point.lng));
          const xs = projected.map((p) => p.x);
          const ys = projected.map((p) => p.y);
          const minX = Math.min(...xs), maxX = Math.max(...xs);
          const minY = Math.min(...ys), maxY = Math.max(...ys);
          const spanX = Math.max(maxX - minX, 240);
          const spanY = Math.max(maxY - minY, 240);
          // Fit into the part of the map that floating UI (panel / top bar + sheet) does not cover.
          const insets = measureMapInsets(root);
          const availW = Math.max(120, width - insets.left - insets.right);
          const availH = Math.max(120, height - insets.top - insets.bottom);
          const nextScale = clamp(Math.min(availW / spanX, availH / spanY), 0.01, 1.6);
          fitScale = nextScale;
          const visCx = insets.left + availW / 2;
          const visCy = insets.top + availH / 2;
          view = {
            tx: (minX + maxX) / 2 - (visCx - width / 2) / nextScale,
            ty: (minY + maxY) / 2 - (visCy - height / 2) / nextScale,
            scale: nextScale,
          };
          root.classList.toggle('animated', animate);
          render();
        };

        const applyTransform = (el: HTMLElement, lat: number, lng: number) => {
          const { x, y } = toScreen(lat, lng);
          el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        };

        const buildPin = (pin: MapPin) => {
          const button = text('button', 'mpin' + (pin.hype ? ' warn' : '') + (pin.order === null ? ' extra' : ''));
          button.type = 'button';
          button.dataset.id = pin.id;
          button.setAttribute('aria-label', (pin.order !== null ? `코스 ${pin.order}번 ` : '확인 필요 후보 ') + pin.name);
          const dot = text('span', 'mpin-dot', pin.order !== null ? String(pin.order) : '!');
          const label = text('span', 'mpin-label');
          label.append(text('b', '', pin.name), text('span', '', pin.category));
          button.append(dot, label);
          button.addEventListener('click', (event) => {
            event.stopPropagation();
            onSelect(pin.id);
          });
          return button;
        };

        const render = () => {
          measure();
          root.classList.toggle('dragging', false);
          // Pins (number dots; bubble shown only for the selected pin via CSS)
          const nextEls = new Map<string, HTMLButtonElement>();
          for (const pin of state.pins) {
            let el = pinEls.get(pin.id);
            if (!el) el = buildPin(pin);
            el.classList.toggle('sel', state.selectedId === pin.id);
            el.classList.toggle('warn', pin.hype);
            if (!el.isConnected) layer.appendChild(el);
            applyTransform(el, pin.lat, pin.lng);
            nextEls.set(pin.id, el);
          }
          for (const [id, el] of pinEls) if (!nextEls.has(id)) el.remove();
          pinEls = nextEls;

          // Selected candidate outside the course
          const focus = state.focus && !state.pins.some((pin) => pin.id === state.focus!.id) ? state.focus : null;
          if (focus) {
            if (!focusEl || focusEl.dataset.id !== focus.id) {
              focusEl?.remove();
              focusEl = buildPin(focus);
              focusEl.classList.add('sel');
              layer.appendChild(focusEl);
            }
            applyTransform(focusEl, focus.lat, focus.lng);
          } else if (focusEl) {
            focusEl.remove();
            focusEl = null;
          }

          // Route
          const points = state.route.map((point) => toScreen(point.lat, point.lng));
          const joined = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
          casing.setAttribute('points', joined);
          line.setAttribute('points', joined);
          line.setAttribute('stroke-dasharray', state.route.length > 1 ? '0.1 8' : '0');
          routeSvg.style.display = points.length > 1 ? 'block' : 'none';

          // Origin dot (label lives in the list, not on the map)
          if (state.anchor) {
            anchorEl.hidden = false;
            applyTransform(anchorEl, state.anchor.lat, state.anchor.lng);
          } else {
            anchorEl.hidden = true;
          }

          // Scale bar (about 84px)
          const meters = 84 / view.scale;
          const nice = niceDistance(meters);
          scaleBar.style.width = Math.max(24, nice / view.scale).toFixed(0) + 'px';
          scaleText.textContent = nice >= 1000 ? (nice / 1000).toFixed(nice % 1000 === 0 ? 0 : 1) + ' km' : nice + ' m';
        };

        // Pan / zoom interactions
        let drag: { id: number; x: number; y: number } | null = null;
        root.addEventListener('pointerdown', (event) => {
          const target = event.target as HTMLElement;
          if (target.closest('.mpin')) return;
          drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
          root.setPointerCapture(event.pointerId);
          root.classList.add('dragging');
        });
        root.addEventListener('pointermove', (event) => {
          if (!drag || drag.id !== event.pointerId) return;
          view = {
            ...view,
            tx: view.tx - (event.clientX - drag.x) / view.scale,
            ty: view.ty - (event.clientY - drag.y) / view.scale,
          };
          drag = { ...drag, x: event.clientX, y: event.clientY };
          render();
        });
        const endDrag = () => {
          drag = null;
          root.classList.remove('dragging');
        };
        root.addEventListener('pointerup', endDrag);
        root.addEventListener('pointercancel', endDrag);
        root.addEventListener(
          'wheel',
          (event) => {
            event.preventDefault();
            const rect = root.getBoundingClientRect();
            zoomAt(event.deltaY < 0 ? 1.18 : 1 / 1.18, event.clientX - rect.left, event.clientY - rect.top);
          },
          { passive: false },
        );

        const zoomAt = (factor: number, screenX: number, screenY: number) => {
          const nextScale = clamp(view.scale * factor, fitScale * 0.45, fitScale * 9);
          const worldX = (screenX - width / 2) / view.scale + view.tx;
          const worldY = (screenY - height / 2) / view.scale + view.ty;
          view = {
            scale: nextScale,
            tx: worldX - (screenX - width / 2) / nextScale,
            ty: worldY - (screenY - height / 2) / nextScale,
          };
          render();
        };

        const resizeObserver = new ResizeObserver(() => {
          measure();
          render();
        });
        resizeObserver.observe(root);

        fit(false);

        const handle: MapHandle = {
          provider: 'svg',
          update(next) {
            state = next;
            const key = [
              next.anchor ? `${next.anchor.lat},${next.anchor.lng}` : '',
              ...next.pins.map((pin) => `${pin.id}:${pin.lat}:${pin.lng}:${pin.order}`),
            ].join('|');
            if (key !== lastKey) {
              lastKey = key;
              fit(false);
            } else {
              render();
            }
          },
          fitTo: () => fit(true),
          zoomIn: () => zoomAt(1.25, width / 2, height / 2),
          zoomOut: () => zoomAt(1 / 1.25, width / 2, height / 2),
          destroy() {
            resizeObserver.disconnect();
            root.remove();
          },
        };
        resolve(handle);
      });
    },
  };
}

function niceDistance(meters: number): number {
  const steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000];
  for (const step of steps) if (meters <= step * 1.35) return step;
  return 20_000;
}
