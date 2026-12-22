import type { MapHandle, MapPin, MapProvider, MapViewState } from './types';
import { measureMapInsets } from './insets';

/* Minimal structural types for the Kakao Maps JS SDK (loaded from dapi.kakao.com). */
type KakaoLatLng = { getLat(): number; getLng(): number };
type KakaoPoint = { x: number; y: number };
type KakaoMap = {
  setCenter(latlng: KakaoLatLng): void;
  getCenter(): KakaoLatLng;
  setBounds(bounds: unknown, paddingTop?: number, paddingRight?: number, paddingBottom?: number, paddingLeft?: number): void;
  setLevel(level: number, options?: { animate?: boolean }): void;
  getLevel(): number;
  panBy(x: number, y: number): void;
  getProjection(): { pointFromCoords(latlng: KakaoLatLng): KakaoPoint };
};
type KakaoOverlay = { setMap(map: KakaoMap | null): void };
type KakaoMapsSdk = {
  load(callback: () => void): void;
  Map: new (el: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  LatLngBounds: new () => { extend(latlng: KakaoLatLng): void };
  CustomOverlay: new (options: { position: KakaoLatLng; content: HTMLElement; xAnchor?: number; yAnchor?: number; zIndex?: number }) => KakaoOverlay;
  event: { addListener(target: unknown, type: string, handler: () => void): void };
};

declare global {
  interface Window {
    kakao?: { maps: KakaoMapsSdk };
  }
}

let sdkPromise: Promise<void> | null = null;

/** Loads the Kakao Maps JS SDK once. Resolves when `kakao.maps` is ready; rejects after 8s or on error. */
export function loadKakaoSdk(appKey: string): Promise<void> {
  if (typeof window === 'undefined' || !appKey) return Promise.reject(new Error('kakao sdk unavailable'));
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      if (error) {
        sdkPromise = null;
        reject(error);
      } else {
        resolve();
      }
    };
    const start = () => {
      try {
        window.kakao!.maps.load(() => finish());
      } catch (error) {
        finish(error instanceof Error ? error : new Error('kakao sdk load error'));
      }
    };
    if (window.kakao?.maps) {
      start();
      return;
    }
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false&libraries=services,clusterer`;
    script.async = true;
    const timer = window.setTimeout(() => finish(new Error('kakao sdk timeout')), 8000);
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.kakao?.maps) start();
      else finish(new Error('kakao sdk missing after load'));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      finish(new Error('kakao sdk network error'));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** Resets the SDK loader (tests only). */
export function resetKakaoSdkForTests() {
  sdkPromise = null;
}

/** A pin is a clean numbered dot; its speech bubble is shown by CSS only when selected. */
function buildPin(pin: MapPin, selected: boolean): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'kpin' + (pin.hype ? ' warn' : '') + (pin.order === null ? ' extra' : '') + (selected ? ' sel' : '');
  el.setAttribute('aria-label', (pin.order !== null ? `코스 ${pin.order}번 ` : '근거 부족 후보 ') + pin.name);
  el.dataset.id = pin.id;
  const dot = document.createElement('span');
  dot.className = 'kpin-dot';
  dot.textContent = pin.order !== null ? String(pin.order) : '!';
  const label = document.createElement('span');
  label.className = 'kpin-label';
  const title = document.createElement('b');
  title.textContent = pin.name;
  const meta = document.createElement('span');
  meta.textContent = pin.category;
  label.append(title, meta);
  el.append(dot, label);
  return el;
}

export function createKakaoProvider(appKey: string): MapProvider {
  return {
    id: 'kakao',
    isAvailable: () => Boolean(appKey),
    async mount(container, initialState, onSelect) {
      await loadKakaoSdk(appKey);
      const sdk = window.kakao!.maps;
      const SVG_NS = 'http://www.w3.org/2000/svg';
      // Route is drawn in our own SVG layer synced to the map projection: avoids the SDK polyline's
      // internal SVG NaN path error (kakao.js 4.5.34) and gives full control over the cobalt dashed style.
      const routeSvg = document.createElementNS(SVG_NS, 'svg');
      routeSvg.setAttribute('class', 'kakao-route');
      routeSvg.setAttribute('aria-hidden', 'true');
      const casingPath = document.createElementNS(SVG_NS, 'path');
      casingPath.setAttribute('class', 'casing');
      const linePath = document.createElementNS(SVG_NS, 'path');
      linePath.setAttribute('class', 'line');
      routeSvg.append(casingPath, linePath);

      const inner = document.createElement('div');
      inner.className = 'kakaomap-inner';
      container.appendChild(inner);

      const startLat = initialState.anchor?.lat ?? initialState.pins[0]?.lat ?? 37.5300;
      const startLng = initialState.anchor?.lng ?? initialState.pins[0]?.lng ?? 127.1235;
      const map = new sdk.Map(inner, { center: new sdk.LatLng(startLat, startLng), level: 4 });

      let overlays: KakaoOverlay[] = [];
      let overlayContents: HTMLElement[] = [];
      let state: MapViewState = initialState;
      let lastKey = '';
      let bounds: InstanceType<KakaoMapsSdk['LatLngBounds']> | null = null;
      let refineTimer: number | undefined;

      const clear = () => {
        for (const overlay of overlays) overlay.setMap(null);
        overlays = [];
        overlayContents = [];
      };

      const redrawRoute = () => {
        if (state.route.length < 2) {
          routeSvg.style.display = 'none';
          return;
        }
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (!width || !height) return;
        // Kakao may rebuild its overlay layer on zoom/bounds changes; re-attach the route SVG below the pins again.
        if (!routeSvg.isConnected) {
          for (const el of overlayContents) {
            if (el.isConnected) {
              const layer = el.parentElement?.parentElement;
              if (layer) {
                layer.appendChild(routeSvg);
                break;
              }
            }
          }
        }
        routeSvg.style.display = 'block';
        // The route SVG lives inside Kakao's overlay layer (a 0×0, transformed container) with a
        // lower z-index than pins — so it stays above the tiles but below markers and bubbles.
        // Position the SVG in viewport coordinates relative to that layer.
        const hostRect = container.getBoundingClientRect();
        const parent = routeSvg.parentElement;
        const layerRect = parent && parent !== container ? parent.getBoundingClientRect() : hostRect;
        routeSvg.style.left = `${(hostRect.left - layerRect.left).toFixed(1)}px`;
        routeSvg.style.top = `${(hostRect.top - layerRect.top).toFixed(1)}px`;
        routeSvg.style.width = `${width}px`;
        routeSvg.style.height = `${height}px`;
        routeSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        const projection = map.getProjection();
        const center = projection.pointFromCoords(map.getCenter());
        const dx = width / 2 - center.x;
        const dy = height / 2 - center.y;
        const projected = state.route.map((point) => projection.pointFromCoords(new sdk.LatLng(point.lat, point.lng)));
        if (![dx, dy, ...projected.flatMap((p) => [p?.x, p?.y])].every((value) => typeof value === 'number' && Number.isFinite(value))) {
          // Before the map settles its layout the projection can be NaN — skip; the next idle/center event redraws.
          routeSvg.style.display = 'none';
          return;
        }
        const d = projected.map((p, index) => `${index === 0 ? 'M' : 'L'}${(p.x + dx).toFixed(1)} ${(p.y + dy).toFixed(1)}`).join(' ');
        casingPath.setAttribute('d', d);
        linePath.setAttribute('d', d);
      };

      const ensureRouteLayer = (content: HTMLElement) => {
        const layer = content.parentElement?.parentElement;
        if (layer && routeSvg.parentElement !== layer) layer.appendChild(routeSvg);
      };

      const addPinOverlay = (pin: MapPin, selected: boolean, zIndex: number) => {
        const el = buildPin(pin, selected);
        overlayContents.push(el);
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          onSelect(pin.id);
        });
        const overlay = new sdk.CustomOverlay({
          position: new sdk.LatLng(pin.lat, pin.lng),
          content: el,
          xAnchor: 0,
          yAnchor: 0,
          zIndex,
        });
        overlay.setMap(map);
        overlays.push(overlay);
        ensureRouteLayer(el);
      };

      const draw = () => {
        clear();
        bounds = new sdk.LatLngBounds();

        if (state.anchor) {
          bounds.extend(new sdk.LatLng(state.anchor.lat, state.anchor.lng));
          const el = document.createElement('div');
          el.className = 'kanchor';
          overlayContents.push(el);
          const dot = document.createElement('span');
          dot.className = 'kanchor-dot';
          el.append(dot);
          const overlay = new sdk.CustomOverlay({ position: new sdk.LatLng(state.anchor.lat, state.anchor.lng), content: el, xAnchor: 0, yAnchor: 0, zIndex: 8 });
          overlay.setMap(map);
          overlays.push(overlay);
          ensureRouteLayer(el);
        }

        for (const pin of state.pins) {
          bounds.extend(new sdk.LatLng(pin.lat, pin.lng));
          addPinOverlay(pin, state.selectedId === pin.id, state.selectedId === pin.id ? 20 : 12);
        }

        // Selected candidate outside the course: show its pin + bubble without changing the fitted view.
        if (state.focus && !state.pins.some((pin) => pin.id === state.focus!.id)) {
          addPinOverlay(state.focus, true, 20);
        }

        redrawRoute();
      };

      /**
       * Fits the course into the map area that is actually visible — avoiding the desktop panel on
       * the left and the mobile top bar + bottom sheet. A projection check corrects any SDK padding quirk.
       */
      const refine = () => {
        if (!bounds) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (!width || !height) return;
        const insets = measureMapInsets(container);
        try {
          const projection = map.getProjection();
          const center = projection.pointFromCoords(map.getCenter());
          const points: KakaoPoint[] = [];
          if (state.anchor) points.push(projection.pointFromCoords(new sdk.LatLng(state.anchor.lat, state.anchor.lng)));
          for (const pin of state.pins) points.push(projection.pointFromCoords(new sdk.LatLng(pin.lat, pin.lng)));
          if (!points.length) return;
          const xs = points.map((point) => point.x - center.x + width / 2);
          const ys = points.map((point) => point.y - center.y + height / 2);
          if (![...xs, ...ys].every((value) => Number.isFinite(value))) return;
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          const visibleLeft = insets.left;
          const visibleRight = width - insets.right;
          const visibleTop = insets.top;
          const visibleBottom = height - insets.bottom;
          const inside = minX >= visibleLeft - 2 && maxX <= visibleRight + 2 && minY >= visibleTop - 2 && maxY <= visibleBottom + 2;
          if (inside) return;
          const dx = Math.round((minX + maxX) / 2 - (visibleLeft + visibleRight) / 2);
          const dy = Math.round((minY + maxY) / 2 - (visibleTop + visibleBottom) / 2);
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) map.panBy(dx, dy);
        } catch {
          /* projection unavailable yet — the map's own bounds fit is still applied */
        }
      };

      const fit = () => {
        if (refineTimer) window.clearTimeout(refineTimer);
        if (!bounds) {
          map.setCenter(new sdk.LatLng(startLat, startLng));
          return;
        }
        const insets = measureMapInsets(container);
        map.setBounds(bounds, insets.top, insets.right, insets.bottom, insets.left);
        // Give Kakao a beat to settle the level, then confirm the pins sit inside the visible rect.
        refineTimer = window.setTimeout(refine, 120);
      };

      sdk.event.addListener(map, 'center_changed', redrawRoute);
      sdk.event.addListener(map, 'zoom_changed', redrawRoute);
      sdk.event.addListener(map, 'idle', redrawRoute);
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      draw();
      fit();
      lastKey = viewKey(initialState);

      const handle: MapHandle = {
        provider: 'kakao',
        update(next) {
          state = next;
          const key = viewKey(next);
          draw();
          if (key !== lastKey) {
            lastKey = key;
            fit();
          }
        },
        fitTo: fit,
        zoomIn: () => map.setLevel(Math.max(1, map.getLevel() - 1), { animate: true }),
        zoomOut: () => map.setLevel(Math.min(14, map.getLevel() + 1), { animate: true }),
        destroy() {
          if (refineTimer) window.clearTimeout(refineTimer);
          clear();
          inner.remove();
          routeSvg.remove();
        },
      };
      return handle;
    },
  };
}

function viewKey(state: MapViewState): string {
  return [
    state.anchor ? `${state.anchor.lat},${state.anchor.lng}` : '',
    ...state.pins.map((pin) => `${pin.id}:${pin.lat}:${pin.lng}:${pin.order}`),
  ].join('|');
}
