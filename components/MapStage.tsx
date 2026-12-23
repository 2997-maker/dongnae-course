'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { KindData } from '@/lib/anboin/types';
import { FOG_PIN_COLORS, RADIUS_M } from '@/lib/anboin/model';
import { loadKakaoSdk, type KakaoMap, type KakaoMapsSdk } from '@/lib/anboin/kakaoLoader';

const NS = 'http://www.w3.org/2000/svg';
const METERS_PER_DEG_LAT = 110_540;
const METERS_PER_DEG_LNG = 111_320;
/** 기본 화면에 담는 반경(800m 원이 화면을 살짝 넘도록) */

type Anchor = { lat: number; lng: number; station: string };

type Props = {
  anchor: Anchor;
  kindData: KindData;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClear: () => void;
  /** 현재 커튼 위치(%) — 탭 지점 판정과 라벨 방향 */
  split: number;
  splitRef: RefObject<number>;
  /** 카카오맵 JavaScript 키 (없으면 간이 벡터 지도) */
  kakaoKey: string;
};

type Pos = { id: string; x: number; y: number };
type FogEl = { id: string; lat: number; lng: number; el: SVGCircleElement };
type AiEl = { id: string; lat: number; lng: number; el: SVGGElement; ring: SVGCircleElement; label: SVGTextElement | null };

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  return element;
}

export default function MapStage({ anchor, kindData, selectedId, onSelect, onClear, split, splitRef, kakaoKey }: Props) {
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
  const [mode, setMode] = useState<'loading' | 'kakao' | 'fallback'>('loading');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const compact = (size.w || 390) < 520;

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
        const map = new sdk.Map(baseRef.current, {
          center: new sdk.LatLng(anchor.lat, anchor.lng),
          level: 4,
          draggable: true,
          scrollwheel: false,
        });
        mapRef.current = map;
        // 반경 800m 원이 화면을 채우도록: 지도가 자리를 잡은 뒤 800m의 픽셀 반지름을 재어 레벨을 한 번 맞춘다.
        const dlat = RADIUS_M / METERS_PER_DEG_LAT;
        const w0 = baseRef.current.clientWidth || 390;
        const h0 = baseRef.current.clientHeight || 600;
        const target = Math.min(w0 * 0.52, h0 * 0.5);
        const adjustLevel = () => {
          try {
            const projection = map.getProjection();
            const center = projection.pointFromCoords(new sdk.LatLng(anchor.lat, anchor.lng));
            const north = projection.pointFromCoords(new sdk.LatLng(anchor.lat + dlat, anchor.lng));
            const radiusPx = Math.hypot(north.x - center.x, north.y - center.y);
            if (!Number.isFinite(radiusPx) || radiusPx <= 0) return;
            const current = map.getLevel();
            const delta = Math.round(Math.log2(radiusPx / target));
            const next = Math.min(8, Math.max(2, current + delta));
            if (next !== current) map.setLevel(next);
            if (rootRef.current) {
              rootRef.current.dataset.level = String(next);
              rootRef.current.dataset.radius = String(Math.round(radiusPx / Math.pow(2, next - current)));
            }
          } catch {
            /* projection not ready */
          }
          scheduleRef.current();
        };
        window.setTimeout(adjustLevel, 450);
        window.setTimeout(adjustLevel, 1100);
        for (const type of ['idle', 'center_changed', 'zoom_changed', 'bounds_changed']) {
          sdk.event.addListener(map, type, () => scheduleRef.current());
        }
        setMode('kakao');
        window.setTimeout(() => scheduleRef.current(), 120);
        window.setTimeout(() => scheduleRef.current(), 600);
      })
      .catch(() => {
        if (!cancelled) setMode('fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [anchor.lat, anchor.lng, kakaoKey]);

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

    const fogEls: FogEl[] = kindData.places.map((place) => {
      const [id, name, lat, lng] = place;
      const c = svg('circle', {
        class: 'ab-pin ab-pin-fog',
        r: baseR,
        fill: FOG_PIN_COLORS.ember,
        'aria-label': name,
        'data-id': id,
      });
      const title = svg('title');
      title.textContent = name;
      c.appendChild(title);
      fogGroup.appendChild(c);
      return { id, lat, lng, el: c };
    });

    const aiEls: AiEl[] = kindData.ai.map((a, index) => {
      const g = svg('g', { class: 'ab-pin ab-pin-ai', 'data-id': a.id });
      const halo = svg('circle', { class: 'ab-ai-halo', r: a.models >= 2 ? 13 : 11, fill: FOG_PIN_COLORS.paper });
      const dot = svg('circle', { class: 'ab-ai-dot', r: a.models >= 2 ? 7.5 : 6, fill: FOG_PIN_COLORS.ink });
      const ring = svg('circle', { class: 'ab-ai-ring', r: 17, fill: 'none', stroke: FOG_PIN_COLORS.ink, 'stroke-width': 2 });
      g.append(halo, dot, ring);
      let label: SVGTextElement | null = null;
      if (a.models >= 2 || kindData.aiCount <= 6 || index < 6) {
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
  }, [kindData, compact]);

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
      const radiusPx = Math.min(w * 0.47, h * 0.34);
      const scale = radiusPx / RADIUS_M;
      const cosLat = Math.cos((anchor.lat * Math.PI) / 180);
      project = (lat, lng) => ({
        x: w / 2 + (lng - anchor.lng) * METERS_PER_DEG_LNG * cosLat * scale,
        y: h / 2 - (lat - anchor.lat) * METERS_PER_DEG_LAT * scale,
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
    const compact = rect.width < 520;
    const pool = onAiSide ? posRef.current.ai : posRef.current.fog;
    const threshold = onAiSide ? (compact ? 30 : 24) : compact ? 22 : 16;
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

  const radiusPx = Math.min((size.w || 390) * 0.47, (size.h || 600) * 0.34);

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
          <g transform={`translate(${(size.w || 390) / 2} ${(size.h || 600) / 2})`} fill="none" stroke="#CFC9BA">
            <circle r={radiusPx * 0.25} strokeDasharray="2 5" />
            <circle r={radiusPx * 0.5} strokeDasharray="2 5" />
            <circle r={radiusPx} strokeDasharray="4 6" />
            <path d={`M ${-radiusPx} 0 H ${radiusPx} M 0 ${-radiusPx} V ${radiusPx}`} strokeDasharray="2 7" />
          </g>
          <text x={(size.w || 390) / 2} y={(size.h || 600) / 2 + 4} textAnchor="middle" className="ab-fallback-station">
            {anchor.station}
          </text>
        </svg>
      )}
      <div ref={baseRef} className="ab-map-base" aria-hidden="true" />
      <svg ref={fogSvgRef} className="ab-pins ab-pins-fog" aria-label="안개 너머 가게 핀" />
      <svg ref={aiSvgRef} className="ab-pins ab-pins-ai" aria-label="AI가 본 가게 핀" />
      <svg ref={topSvgRef} className="ab-pins ab-pins-top" aria-hidden="true" />
      {mode === 'loading' && <span className="ab-map-loading">지도를 불러오는 중…</span>}
      {mode === 'fallback' && <span className="ab-fallback-note">간이 지도 · 카카오 지도 미연결</span>}
    </div>
  );
}
