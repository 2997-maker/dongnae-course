import type { MapHandle, MapProvider, MapViewState } from './types';

/* Minimal structural types for the Kakao Maps JS SDK (loaded from dapi.kakao.com). */
type KakaoLatLng = { getLat(): number; getLng(): number };
type KakaoPoint = { x: number; y: number };
type KakaoMap = {
  setCenter(latlng: KakaoLatLng): void;
  getCenter(): KakaoLatLng;
  setBounds(bounds: unknown): void;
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
      container.appendChild(routeSvg);

      const inner = document.createElement('div');
      inner.className = 'kakaomap-inner';
      container.appendChild(inner);

      const startLat = initialState.anchor?.lat ?? initialState.pins[0]?.lat ?? 37.5300;
      const startLng = initialState.anchor?.lng ?? initialState.pins[0]?.lng ?? 127.1235;
      const map = new sdk.Map(inner, { center: new sdk.LatLng(startLat, startLng), level: 4 });

      let overlays: KakaoOverlay[] = [];
      let state: MapViewState = initialState;
      let lastKey = '';
      let bounds: InstanceType<KakaoMapsSdk['LatLngBounds']> | null = null;

      const clear = () => {
        for (const overlay of overlays) overlay.setMap(null);
        overlays = [];
      };

      const redrawRoute = () => {
        if (state.route.length < 2) {
          routeSvg.style.display = 'none';
          return;
        }
        routeSvg.style.display = 'block';
        const width = container.clientWidth;
        const height = container.clientHeight;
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

      const buildPin = (id: string, order: number | null, name: string, category: string, hype: boolean, selected: boolean) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'kpin' + (hype ? ' warn' : '') + (order === null ? ' extra' : '') + (selected ? ' sel' : '');
        el.setAttribute('aria-label', (order !== null ? `코스 ${order}번 ` : '허수 주의 후보 ') + name);
        el.dataset.id = id;
        const dot = document.createElement('span');
        dot.className = 'kpin-dot';
        dot.textContent = order !== null ? String(order) : '!';
        const label = document.createElement('span');
        label.className = 'kpin-label';
        const title = document.createElement('b');
        title.textContent = name;
        const meta = document.createElement('span');
        meta.textContent = category;
        label.append(title, meta);
        el.append(dot, label);
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          onSelect(id);
        });
        return el;
      };

      const draw = () => {
        clear();
        bounds = new sdk.LatLngBounds();

        if (state.anchor) {
          bounds.extend(new sdk.LatLng(state.anchor.lat, state.anchor.lng));
          const el = document.createElement('div');
          el.className = 'kanchor';
          const dot = document.createElement('span');
          dot.className = 'kanchor-dot';
          const label = document.createElement('span');
          label.className = 'kanchor-label';
          label.textContent = '출발 · ' + state.anchor.name;
          el.append(dot, label);
          const overlay = new sdk.CustomOverlay({ position: new sdk.LatLng(state.anchor.lat, state.anchor.lng), content: el, xAnchor: 0, yAnchor: 0, zIndex: 8 });
          overlay.setMap(map);
          overlays.push(overlay);
        }

        redrawRoute();

        for (const leg of state.legs) {
          const el = document.createElement('div');
          el.className = 'kleg';
          el.textContent = `~${Math.max(1, Math.round(leg.minutes))}분`;
          const overlay = new sdk.CustomOverlay({ position: new sdk.LatLng(leg.lat, leg.lng), content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: 8 });
          overlay.setMap(map);
          overlays.push(overlay);
        }

        for (const pin of state.pins) {
          bounds.extend(new sdk.LatLng(pin.lat, pin.lng));
          const el = buildPin(pin.id, pin.order, pin.name, pin.category, pin.hype, state.selectedId === pin.id);
          const overlay = new sdk.CustomOverlay({ position: new sdk.LatLng(pin.lat, pin.lng), content: el, xAnchor: 0, yAnchor: 0, zIndex: state.selectedId === pin.id ? 20 : 12 });
          overlay.setMap(map);
          overlays.push(overlay);
        }
      };

      // Center the route in the visible map area (right of the desktop panel / between the mobile top bar and sheet).
      let pendingOffset = false;
      const applyOffset = () => {
        if (!pendingOffset) return;
        pendingOffset = false;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width >= 1024) map.panBy(-212, 0);
        else {
          // Mobile: visible map sits between the top bar (~250px) and the half-open sheet (~42% of height).
          const offset = Math.max(0, Math.round(height / 2 - (250 + 0.58 * height) / 2));
          map.panBy(0, offset);
        }
      };
      const fit = () => {
        if (bounds) map.setBounds(bounds);
        else map.setCenter(new sdk.LatLng(startLat, startLng));
        pendingOffset = true;
        window.setTimeout(applyOffset, 350);
      };

      // Kakao's SVG polyline renderer logs a NaN path error if drawn before the map has laid out.
      sdk.event.addListener(map, 'center_changed', redrawRoute);
      sdk.event.addListener(map, 'zoom_changed', redrawRoute);
      sdk.event.addListener(map, 'idle', () => {
        redrawRoute();
        applyOffset();
      });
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
