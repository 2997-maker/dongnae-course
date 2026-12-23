'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { LiveView, StageAiPin, StageFogPin } from '@/lib/anboin/types';
import { FOG_PIN_COLORS } from '@/lib/anboin/model';
import { autoLevelForWidth } from '@/lib/anboin/live';
import { loadKakaoSdk, type KakaoMap, type KakaoMapsSdk } from '@/lib/anboin/kakaoLoader';

const NS = 'http://www.w3.org/2000/svg';
const METERS_PER_DEG_LAT = 110_540;
const METERS_PER_DEG_LNG = 111_320;
/** 간이 지도(카카오 SDK 없음)용 축척 근사 — 실제 카카오맵 레벨 4 ≈ 2m/px (레벨 3 ≈ 1m/px) */
const FALLBACK_M_PER_PX_AT_LEVEL4 = 2;

export type FlyTo = { lat: number; lng: number; level: number; nonce: number };

type Props = {
  /** 지도 첫 중심 좌표 */
  initialCenter: { lat: number; lng: number };
  /** 처음 레벨 — null 이면 화면 폭에 맞는 기본 레벨(보통 4 · 아주 넓은 화면 3) */
  initialLevel: number | null;
  ai: StageAiPin[];
  fog: StageFogPin[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClear: () => void;
  /** 현재 커튼 위치(%) — 탭 지점 판정과 라벨 방향 */
  split: number;
  splitRef: RefObject<number>;
  /** 카카오맵 JavaScript 키 (없으면 간이 지도) */
  kakaoKey: string;
  /** 지도를 움직였을 때(또는 첫 진입) 호출 — 450ms 디바운스 */
  onViewIdle?: (view: LiveView) => void;
  /** 검색 결과·내 위치로 지도를 옮기고 바로 조회하게 함 */
  flyTo?: FlyTo | null;
  /** 카카오 지도가 준비되기 전에 지도 자리에 먼저 그리는 실측 프리뷰(또는 빈 안내) — "불러오는 중" 빈 화면 방지 */
  preview?: ReactNode;
};

type Pos = { id: string; x: number; y: number };
type FogEl = { id: string; lat: number; lng: number; el: SVGCircleElement };
type AiEl = { id: string; lat: number; lng: number; el: SVGGElement; ring: SVGCircleElement; label: SVGTextElement | null };

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  return element;
}

/** 카카오 지도 없이도 같은 중심·레벨의 화면 범위를 근사해 실시간 조회를 이어 간다 */
function syntheticView(center: { lat: number; lng: number }, level: number, w: number, h: number): LiveView {
  const mpp = FALLBACK_M_PER_PX_AT_LEVEL4 * Math.pow(2, level - 4);
  const dLat = ((h * mpp) / 2) / METERS_PER_DEG_LAT;
  const dLng = ((w * mpp) / 2) / (METERS_PER_DEG_LNG * Math.cos((center.lat * Math.PI) / 180));
  return {
    center,
    level,
    bounds: {
      sw: { lat: center.lat - dLat, lng: center.lng - dLng },
      ne: { lat: center.lat + dLat, lng: center.lng + dLng },
    },
  };
}

export default function MapStage({
  initialCenter,
  initialLevel,
  ai,
  fog,
  selectedId,
  onSelect,
  onClear,
  split,
  splitRef,
  kakaoKey,
  onViewIdle,
  flyTo,
  preview,
}: Props) {
  const repositionRef = useRef<() => void>(() => {});
  const rootRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const fogSvgRef = useRef<SVGSVGElement>(null);
  const aiSvgRef = useRef<SVGSVGElement>(null);
  const topSvgRef = useRef<SVGSVGElement>(null);
  const markerRef = useRef<{ g: SVGGElement; dot: SVGCircleElement } | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;
  const fogElsRef = useRef<FogEl[]>([]);
  const aiElsRef = useRef<AiEl[]>([]);
  const posRef = useRef<{ fog: Pos[]; ai: Pos[] }>({ fog: [], ai: [] });
  const mapRef = useRef<KakaoMap | null>(null);
  const sdkRef = useRef<KakaoMapsSdk | null>(null);
  const rafRef = useRef(0);
  const scheduleRef = useRef<() => void>(() => {});
  const applySelectionRef = useRef<() => void>(() => {});
  const onViewIdleRef = useRef<Props['onViewIdle']>(onViewIdle);
  onViewIdleRef.current = onViewIdle;
  const fallbackViewRef = useRef<LiveView | null>(null);

  // 지도 초기값은 마운트 시점 값만 사용한다
  const initialRef = useRef<{ center: { lat: number; lng: number }; level: number | null }>({
    center: initialCenter,
    level: initialLevel,
  });
  const expectedRef = useRef<{ lat: number; lng: number; level: number } | null>(null);
  const forceIdleRef = useRef(false);
  const readyAtRef = useRef(0);
  const idleTimerRef = useRef(0);
  const handleIdleRef = useRef<() => void>(() => {});

  const [mode, setMode] = useState<'loading' | 'kakao' | 'fallback'>('loading');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const compact = (size.w || 390) < 520;

  const readView = (): LiveView | null => {
    const map = mapRef.current;
    if (!map) return null;
    try {
      const c = map.getCenter();
      const bounds = map.getBounds();
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      return {
        center: { lat: c.getLat(), lng: c.getLng() },
        level: map.getLevel(),
        bounds: {
          sw: { lat: sw.getLat(), lng: sw.getLng() },
          ne: { lat: ne.getLat(), lng: ne.getLng() },
        },
      };
    } catch {
      return null;
    }
  };

  handleIdleRef.current = () => {
    if (!onViewIdleRef.current) return;
    const view = readView();
    if (!view) return;
    const force = forceIdleRef.current;
    if (!force) {
      if (Date.now() < readyAtRef.current) return;
      const exp = expectedRef.current;
      const moved =
        !exp ||
        Math.abs(view.center.lat - exp.lat) > 1.5e-5 ||
        Math.abs(view.center.lng - exp.lng) > 2e-5 ||
        view.level !== exp.level;
      if (!moved) return;
    }
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = 0;
      const v = readView();
      if (!v) return;
      forceIdleRef.current = false;
      expectedRef.current = { lat: v.center.lat, lng: v.center.lng, level: v.level };
      if (rootRef.current) rootRef.current.dataset.level = String(v.level);
      onViewIdleRef.current?.(v);
    }, 450);
  };

  // ── 지도 SDK 초기화 (키가 없거나 실패하면 간이 지도) ─────────────────────────
  useEffect(() => {
    let cancelled = false;
    const root = rootRef.current;
    if (!root) return;
    if (!kakaoKey) {
      setMode('fallback');
      return;
    }
    loadKakaoSdk(kakaoKey)
      .then(() => {
        if (cancelled || !window.kakao?.maps || !baseRef.current) return;
        const sdk = window.kakao.maps;
        sdkRef.current = sdk;
        const init = initialRef.current;
        const startLevel = init.level ?? autoLevelForWidth(baseRef.current.clientWidth || 390);
        const map = new sdk.Map(baseRef.current, {
          center: new sdk.LatLng(init.center.lat, init.center.lng),
          level: startLevel,
          draggable: true,
          scrollwheel: true,
        });
        mapRef.current = map;
        expectedRef.current = { lat: init.center.lat, lng: init.center.lng, level: startLevel };
        readyAtRef.current = Date.now() + 500;
        root.dataset.level = String(startLevel);

        for (const type of ['idle', 'center_changed', 'zoom_changed', 'bounds_changed']) {
          sdk.event.addListener(map, type, () => scheduleRef.current());
        }
        sdk.event.addListener(map, 'idle', () => handleIdleRef.current());
        setMode('kakao');
        window.setTimeout(() => scheduleRef.current(), 120);
        window.setTimeout(() => scheduleRef.current(), 600);
        // 첫 화면: 지도가 자리를 잡으면 한 번 조회한다
        window.setTimeout(() => {
          if (cancelled) return;
          forceIdleRef.current = true;
          handleIdleRef.current();
        }, 400);
      })
      .catch(() => {
        if (!cancelled) setMode('fallback');
      });
    return () => {
      cancelled = true;
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [initialCenter.lat, initialCenter.lng, initialLevel, kakaoKey]);

  // ── 간이 지도: 카카오 SDK 없이도 첫 화면 범위를 근사해 바로 조회 ──────────
  useEffect(() => {
    if (mode !== 'fallback') return;
    const root = rootRef.current;
    const w = root?.clientWidth || 390;
    const h = root?.clientHeight || 600;
    const init = initialRef.current;
    const level = init.level ?? autoLevelForWidth(w);
    const view = syntheticView(init.center, level, w, h);
    fallbackViewRef.current = view;
    onViewIdleRef.current?.(view);
    scheduleRef.current();
  }, [mode]);

  // ── 검색·내 위치로 지도 이동 → 바로 조회 ──────────────────────────────────
  useEffect(() => {
    if (!flyTo) return;
    const map = mapRef.current;
    const sdk = sdkRef.current;
    if (map && sdk) {
      try {
        map.setLevel(flyTo.level);
        map.setCenter(new sdk.LatLng(flyTo.lat, flyTo.lng));
        expectedRef.current = { lat: flyTo.lat, lng: flyTo.lng, level: flyTo.level };
        forceIdleRef.current = true;
        readyAtRef.current = 0;
        window.setTimeout(() => handleIdleRef.current(), 220);
      } catch {
        /* map not ready */
      }
      return;
    }
    if (mode === 'fallback') {
      const root = rootRef.current;
      const w = root?.clientWidth || 390;
      const h = root?.clientHeight || 600;
      const view = syntheticView({ lat: flyTo.lat, lng: flyTo.lng }, flyTo.level, w, h);
      fallbackViewRef.current = view;
      onViewIdleRef.current?.(view);
      scheduleRef.current();
    }
  }, [flyTo, mode]);

  // ── 안개 위 선택 마커 (선택한 핀이 안개 너머에 있어도 보이도록) ────────────
  useEffect(() => {
    const topSvg = topSvgRef.current;
    if (!topSvg) return;
    topSvg.replaceChildren();
    const g = svg('g', { class: 'ab-sel-marker', display: 'none' });
    const halo = svg('circle', { r: 21, fill: 'none', stroke: FOG_PIN_COLORS.paper, 'stroke-width': 7, opacity: 0.92 });
    const ring = svg('circle', { r: 21, fill: 'none', stroke: FOG_PIN_COLORS.ink, 'stroke-width': 2.2 });
    const dot = svg('circle', { r: 5.5, fill: FOG_PIN_COLORS.ember, stroke: FOG_PIN_COLORS.paper, 'stroke-width': 1.5 });
    g.append(halo, ring, dot);
    topSvg.appendChild(g);
    markerRef.current = { g, dot };
  }, []);

  // ── 핀 SVG 생성 ──────────────────────────────────────────────────────────
  useEffect(() => {
    const fogSvg = fogSvgRef.current;
    const aiSvg = aiSvgRef.current;
    if (!fogSvg || !aiSvg) return;
    fogSvg.replaceChildren();
    aiSvg.replaceChildren();
    const fogGroup = svg('g');
    const aiGroup = svg('g');
    fogSvg.appendChild(fogGroup);
    aiSvg.appendChild(aiGroup);

    const baseR = compact ? 3.3 : 4.2;

    const fogEls: FogEl[] = fog.map((place) => {
      const c = svg('circle', {
        class: 'ab-pin ab-pin-fog',
        r: baseR,
        fill: FOG_PIN_COLORS.ember,
        'aria-label': place.name,
        'data-id': place.id,
      });
      const title = svg('title');
      title.textContent = place.name;
      c.appendChild(title);
      fogGroup.appendChild(c);
      return { id: place.id, lat: place.lat, lng: place.lng, el: c };
    });

    const aiEls: AiEl[] = ai.map((a, index) => {
      const g = svg('g', { class: 'ab-pin ab-pin-ai', 'data-id': a.id });
      const halo = svg('circle', { class: 'ab-ai-halo', r: a.models >= 2 ? 13 : 11, fill: FOG_PIN_COLORS.paper });
      const dot = svg('circle', { class: 'ab-ai-dot', r: a.models >= 2 ? 7.5 : 6, fill: FOG_PIN_COLORS.ink });
      const ring = svg('circle', { class: 'ab-ai-ring', r: 17, fill: 'none', stroke: FOG_PIN_COLORS.ink, 'stroke-width': 2 });
      g.append(halo, dot, ring);
      let label: SVGTextElement | null = null;
      if (a.models >= 2 || ai.length <= 6 || index < 6) {
        label = svg('text', { class: 'ab-ai-label', x: 12, y: 4 });
        label.textContent = a.name;
        g.appendChild(label);
      }
      const title = svg('title');
      title.textContent = `${a.name} — 6개 모델 중 ${a.models}곳 언급`;
      g.appendChild(title);
      aiGroup.appendChild(g);
      return { id: a.id, lat: a.lat, lng: a.lng, el: g, ring, label };
    });

    fogElsRef.current = fogEls;
    aiElsRef.current = aiEls;
    applySelectionRef.current();
    scheduleRef.current();
  }, [ai, fog, compact]);

  // ── 선택 강조 ─────────────────────────────────────────────────────────────
  const applySelection = () => {
    const baseR = compact ? 3.3 : 4.2;
    for (const item of fogElsRef.current) {
      const sel = item.id === selectedId;
      item.el.classList.toggle('sel', sel);
      item.el.setAttribute('r', String(sel ? baseR + 3.2 : baseR));
    }
    for (const item of aiElsRef.current) {
      item.el.classList.toggle('sel', item.id === selectedId);
    }
  };
  applySelectionRef.current = applySelection;

  useEffect(() => {
    applySelectionRef.current();
    scheduleRef.current();
  }, [selectedId]);

  // ── 좌표 → 화면 픽셀 투영 ────────────────────────────────────────────────
  const reposition = () => {
    const root = rootRef.current;
    const fogSvg = fogSvgRef.current;
    const aiSvg = aiSvgRef.current;
    if (!root || !fogSvg || !aiSvg) return;
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    for (const s of [fogSvg, aiSvg]) {
      s.setAttribute('viewBox', `0 0 ${w} ${h}`);
      s.setAttribute('width', String(w));
      s.setAttribute('height', String(h));
    }

    let project: (lat: number, lng: number) => { x: number; y: number };
    const map = mapRef.current;
    if (mode === 'kakao' && map && window.kakao?.maps) {
      try {
        const sdk = window.kakao.maps;
        const projection = map.getProjection();
        const center = projection.pointFromCoords(map.getCenter());
        const cache = new Map<string, { x: number; y: number }>();
        project = (lat, lng) => {
          const key = `${lat},${lng}`;
          const hit = cache.get(key);
          if (hit) return hit;
          const p = projection.pointFromCoords(new sdk.LatLng(lat, lng));
          const point = { x: p.x - center.x + w / 2, y: p.y - center.y + h / 2 };
          cache.set(key, point);
          return point;
        };
      } catch {
        return;
      }
    } else {
      const fv = fallbackViewRef.current;
      const center = fv?.center ?? initialRef.current.center;
      const level = fv?.level ?? initialRef.current.level ?? autoLevelForWidth(w);
      const mpp = FALLBACK_M_PER_PX_AT_LEVEL4 * Math.pow(2, level - 4);
      const cosLat = Math.cos((center.lat * Math.PI) / 180);
      project = (lat, lng) => ({
        x: w / 2 + ((lng - center.lng) * METERS_PER_DEG_LNG * cosLat) / mpp,
        y: h / 2 - ((lat - center.lat) * METERS_PER_DEG_LAT) / mpp,
      });
    }

    const fogPos: Pos[] = [];
    for (const item of fogElsRef.current) {
      const p = project(item.lat, item.lng);
      item.el.setAttribute('cx', p.x.toFixed(1));
      item.el.setAttribute('cy', p.y.toFixed(1));
      fogPos.push({ id: item.id, x: p.x, y: p.y });
    }
    const aiPos: Pos[] = [];
    const splitPx = (w * splitRef.current) / 100;
    const labelEdge = Math.min(w, splitPx);
    for (const item of aiElsRef.current) {
      const p = project(item.lat, item.lng);
      item.el.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      if (item.label) {
        // 핀 자체가 커튼(또는 화면 오른쪽 끝) 밖으로 잘리면 라벨도 숨기고,
        // 공간이 좁으면 이름이 잘리지 않도록 핀 왼쪽에 붙인다.
        const gap = labelEdge - p.x;
        item.label.style.display = gap < 8 ? 'none' : '';
        const flip = gap < 176 && p.x > 110;
        item.label.setAttribute('x', flip ? '-12' : '12');
        item.label.setAttribute('text-anchor', flip ? 'end' : 'start');
      }
      aiPos.push({ id: item.id, x: p.x, y: p.y });
    }
    posRef.current = { fog: fogPos, ai: aiPos };

    // 선택 마커
    const marker = markerRef.current;
    if (marker) {
      const selected = selectedIdRef.current;
      const target =
        selected == null
          ? null
          : fogElsRef.current.find((f) => f.id === selected) ?? aiElsRef.current.find((a) => a.id === selected);
      if (target) {
        const p = project(target.lat, target.lng);
        marker.g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        marker.g.setAttribute('display', 'inline');
        marker.dot.setAttribute('fill', selected === target.id && aiElsRef.current.some((a) => a.id === selected) ? FOG_PIN_COLORS.ink : FOG_PIN_COLORS.ember);
      } else {
        marker.g.setAttribute('display', 'none');
      }
    }
  };
  repositionRef.current = reposition;

  const schedule = () => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      repositionRef.current();
    });
  };
  scheduleRef.current = schedule;

  useEffect(() => {
    scheduleRef.current();
  }, [mode]);

  // 커튼을 움직일 때 AI 핀 라벨 방향(왼쪽/오른쪽)을 다시 계산
  useEffect(() => {
    scheduleRef.current();
  }, [split]);

  // 크기 변화 추적 (모바일 회전·리사이즈·시트 열림)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      scheduleRef.current();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // ── 탭(가까운 핀 선택) ────────────────────────────────────────────────────
  const downRef = useRef<{ x: number; y: number } | null>(null);
  const handlePointerDown = (e: React.PointerEvent) => {
    downRef.current = { x: e.clientX, y: e.clientY };
  };
  const handlePointerUp = (e: React.PointerEvent) => {
    const down = downRef.current;
    downRef.current = null;
    if (!down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return; // 지도 드래그
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const splitPx = (rect.width * splitRef.current) / 100;
    const onAiSide = x <= splitPx;
    const compactNow = rect.width < 520;
    const pool = onAiSide ? posRef.current.ai : posRef.current.fog;
    const threshold = onAiSide ? (compactNow ? 30 : 24) : compactNow ? 22 : 16;
    let best: Pos | null = null;
    let bestD = threshold;
    for (const p of pool) {
      const distance = Math.hypot(p.x - x, p.y - y);
      if (distance <= bestD) {
        best = p;
        bestD = distance;
      }
    }
    if (best) onSelect(best.id);
    else onClear();
  };

  return (
    <div
      ref={rootRef}
      className="ab-map"
      data-map={mode}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {mode === 'fallback' && (
        <svg className="ab-map-fallback" aria-hidden="true" viewBox={`0 0 ${size.w || 390} ${size.h || 600}`}>
          <defs>
            <pattern id="ab-dots" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1.1" fill="#D9D4C8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="#EDEAE2" />
          <rect width="100%" height="100%" fill="url(#ab-dots)" />
          <g
            transform={`translate(${(size.w || 390) / 2} ${(size.h || 600) / 2})`}
            fill="none"
            stroke="#CFC9BA"
          >
            <circle r={Math.min((size.w || 390) * 0.12, (size.h || 600) * 0.09)} strokeDasharray="2 5" />
            <circle r={Math.min((size.w || 390) * 0.24, (size.h || 600) * 0.18)} strokeDasharray="2 5" />
            <circle r={Math.min((size.w || 390) * 0.36, (size.h || 600) * 0.27)} strokeDasharray="4 6" />
            <path
              d={`M ${-Math.min((size.w || 390) * 0.36, (size.h || 600) * 0.27)} 0 H ${Math.min((size.w || 390) * 0.36, (size.h || 600) * 0.27)} M 0 ${-Math.min((size.w || 390) * 0.36, (size.h || 600) * 0.27)} V ${Math.min((size.w || 390) * 0.36, (size.h || 600) * 0.27)}`}
              strokeDasharray="2 7"
            />
          </g>
        </svg>
      )}
      <div ref={baseRef} className="ab-map-base" aria-hidden="true" />
      <svg ref={fogSvgRef} className="ab-pins ab-pins-fog" aria-label="안개 너머 가게 핀" />
      <svg ref={aiSvgRef} className="ab-pins ab-pins-ai" aria-label="AI가 본 가게 핀" />
      <svg ref={topSvgRef} className="ab-pins ab-pins-top" aria-hidden="true" />
      {mode === 'loading' && preview}
      {mode === 'fallback' && <span className="ab-fallback-note">간이 지도 · 카카오 지도 미연결</span>}
    </div>
  );
}
