'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapStage from './MapStage';
import MethodSheet from './MethodSheet';
import {
  FOG_PIN_COLORS,
  SPLIT_DEFAULT,
  SPLIT_MAX,
  SPLIT_MIN,
  clampSplit,
  fogForSplit,
  fogPlaceInfo,
  formatMeters,
  formatPct,
  headlineLine,
  insightFor,
  shareQuery,
  stepSplit,
  viewPath,
} from '@/lib/anboin/model';
import { genrankEntityUrl, kakaoPlaceUrl } from '@/lib/links';
import type { AreaData, AreaSummary, DatasetMeta, Kind, MethodRow } from '@/lib/anboin/types';

type Props = {
  area: AreaData;
  kind: Kind;
  areas: AreaSummary[];
  meta: DatasetMeta;
  initialSplit: number;
  initialSplitExplicit: boolean;
  initialPlace: string | null;
  kakaoKey: string;
  table: MethodRow[];
};

const KINDS: { id: Kind; label: string }[] = [
  { id: 'cafe', label: '카페' },
  { id: 'dining', label: '음식점' },
];

export default function AnboinApp({
  area,
  kind,
  areas,
  meta,
  initialSplit,
  initialSplitExplicit,
  initialPlace,
  kakaoKey,
  table,
}: Props) {
  const kindData = area.kinds[kind];
  const [split, setSplit] = useState(initialSplit);
  const [selectedId, setSelectedId] = useState<string | null>(initialPlace);
  const [methodOpen, setMethodOpen] = useState(false);
  const [hintOn, setHintOn] = useState(false);

  const stageRef = useRef<HTMLElement>(null);
  const splitRef = useRef(split);
  splitRef.current = split;
  const dragRef = useRef(false);
  const hintRunningRef = useRef(false);
  const mountedRef = useRef(false);

  // 진입 1회 힌트: 커튼이 42% → 56% → 42%로 살짝 움직여 "밀 수 있다"를 보여 준다.
  useEffect(() => {
    if (initialSplitExplicit) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (window.sessionStorage.getItem('anboin-hint')) return;
      window.sessionStorage.setItem('anboin-hint', '1');
    } catch {
      /* storage unavailable */
    }
    let raf = 0;
    const start = performance.now();
    const duration = 1500;
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    hintRunningRef.current = true;
    setHintOn(true);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      let value: number;
      if (t < 0.45) value = SPLIT_DEFAULT + 14 * ease(t / 0.45);
      else value = 56 - 14 * ease((t - 0.45) / 0.55);
      setSplit(Math.round(value * 10) / 10);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        hintRunningRef.current = false;
        setHintOn(false);
        setSplit(SPLIT_DEFAULT);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [initialSplitExplicit]);

  // 커튼 위치·선택 가게를 주소창 쿼리로 반영(히스토리 추가 없이)
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (hintRunningRef.current) return;
    const timer = window.setTimeout(() => {
      const query = shareQuery(split, selectedId);
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${query}`);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [split, selectedId]);

  const updateFromClientX = useCallback((clientX: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width) return;
    setSplit(clampSplit(((clientX - rect.left) / rect.width) * 100));
  }, []);

  const onHandleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = true;
    hintRunningRef.current = false;
    setHintOn(false);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* older browsers */
    }
  };
  const onHandleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    updateFromClientX(e.clientX);
  };
  const onHandleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    dragRef.current = false;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };
  const onHandleKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    setSplit((prev) => stepSplit(prev, e.key as 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End', e.shiftKey));
  };

  const selected = useMemo(() => {
    if (!selectedId) return null;
    const ai = kindData.ai.find((a) => a.id === selectedId);
    if (ai) return { type: 'ai' as const, ai };
    const idx = kindData.places.findIndex((p) => p[0] === selectedId);
    if (idx >= 0) return { type: 'fog' as const, info: fogPlaceInfo(kindData, kindData.places[idx]) };
    return null;
  }, [selectedId, kindData]);

  const onSelect = useCallback((id: string) => setSelectedId(id), []);
  const onClear = useCallback(() => setSelectedId(null), []);

  const fog = fogForSplit(split);
  const stageStyle = {
    '--split': `${split}%`,
    '--fog-alpha': String(fog.alpha),
    '--fog-blur': `${fog.blur}px`,
  } as React.CSSProperties;

  const aiTagRight = `calc(${100 - split}% + 10px)`;
  const fogTagLeft = `calc(${split}% + 10px)`;

  return (
    <div className="ab-app" style={stageStyle}>
      <aside className="ab-panel">
        <div className="ab-brandrow">
          <Link href="/" className="ab-brand">
            {meta.service}
          </Link>
          <button type="button" className="ab-method-btn" onClick={() => setMethodOpen(true)}>
            방법
          </button>
        </div>
        <p className="ab-sub">{meta.subtitle}</p>

        <nav className="ab-controls" aria-label="동네와 업종 선택">
          <div className="ab-areas">
            {areas.map((item) => (
              <Link
                key={item.id}
                href={viewPath(item.id, kind)}
                className="ab-area"
                data-active={item.id === area.id}
                aria-current={item.id === area.id ? 'page' : undefined}
              >
                {item.name}
              </Link>
            ))}
          </div>
          <div className="ab-kinds" role="group" aria-label="업종">
            {KINDS.map((item) => (
              <Link
                key={item.id}
                href={viewPath(area.id, item.id)}
                className="ab-kind"
                data-active={item.id === kind}
                aria-current={item.id === kind ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>

        <section className="ab-stat" aria-label="핵심 수치">
          <p className="ab-eyebrow">
            {area.district} {area.name} · {area.station} 반경 {meta.radiusM}m · {meta.week}주
          </p>
          <p className="ab-bigline">
            <strong className="ab-pct">{formatPct(kindData.pct)}</strong>
            <span className="ab-bigtext">
              {headlineLine(area, kindData).replace(`${formatPct(kindData.pct)} `, '').replace(' 안 보임', '')}
              <em> 안 보임</em>
            </span>
          </p>
          <p className="ab-insight">{insightFor(area, kindData)}</p>
        </section>

        <div className="ab-legend" aria-hidden="true">
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ink" /> AI가 본 곳 <b>{kindData.aiCount}곳</b>
          </span>
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ember" /> 안개 너머 <b>{kindData.invisible}곳</b>
          </span>
        </div>

        <p className="ab-howto">지도 위 커튼을 왼쪽으로 밀어 안개를 걷어 보세요.</p>

        <footer className="ab-panel-foot">
          <button type="button" className="ab-foot-link" onClick={() => setMethodOpen(true)}>
            측정 방법과 한계
          </button>
          <p className="ab-credit">
            출처: {meta.source} · {meta.week}주({meta.weekStart}) 측정 · 카카오 로컬 {meta.kakaoFetchedAt} 조회
          </p>
        </footer>
      </aside>

      <main className="ab-stage" ref={stageRef} data-split={Math.round(split)} aria-label={`${area.station} 반경 ${meta.radiusM}m ${kindData.label} 지도`}>
        <MapStage
          anchor={{ lat: area.lat, lng: area.lng, station: area.station }}
          kindData={kindData}
          selectedId={selected?.type === 'fog' || selected?.type === 'ai' ? selectedId : null}
          onSelect={onSelect}
          onClear={onClear}
          split={split}
          splitRef={splitRef}
          kakaoKey={kakaoKey}
        />

        <div className="ab-fog" data-alpha={fog.alpha} data-blur={fog.blur} data-revealed={fog.reveal > 0.05} aria-hidden="true">
          <span className="ab-fog-edge" />
          <span className="ab-fog-drift" />
        </div>

        <div className="ab-tag ab-tag-ai" style={{ right: aiTagRight }}>
          <i className="ab-dot ab-dot-ink" /> AI가 본 곳 <b>{kindData.aiCount}곳</b>
        </div>
        <div className="ab-tag ab-tag-fog" style={{ left: fogTagLeft }}>
          <i className="ab-dot ab-dot-ember" /> 안개 너머 <b>{kindData.invisible}곳</b>
        </div>

        <div className="ab-curtain" data-hint={hintOn}>
          <button
            type="button"
            className="ab-handle"
            role="slider"
            aria-label="안개 커튼 — 왼쪽으로 밀어 안개 걷기"
            aria-valuemin={SPLIT_MIN}
            aria-valuemax={SPLIT_MAX}
            aria-valuenow={Math.round(split)}
            aria-valuetext={`AI가 본 곳 ${Math.round(split)}% · 안개 너머 ${Math.round(100 - split)}%`}
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            onKeyDown={onHandleKey}
          >
            <span className="ab-handle-line" />
            <span className="ab-knob" aria-hidden="true">
              <svg width="26" height="16" viewBox="0 0 26 16" fill="none">
                <path d="M9 2 L3 8 L9 14" stroke={FOG_PIN_COLORS.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M17 2 L23 8 L17 14" stroke={FOG_PIN_COLORS.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 8 H17" stroke={FOG_PIN_COLORS.ink} strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span className="ab-knob-label">안개 걷기</span>
            </span>
          </button>
        </div>

        <button type="button" className="ab-stage-credit" onClick={() => setMethodOpen(true)}>
          출처: {meta.source} · {meta.week}주 측정
        </button>

        <section className="ab-sheet" data-open={selected ? 'true' : 'false'} aria-live="polite" aria-hidden={!selected}>
          {selected && (
            <div className="ab-sheet-inner">
              <button type="button" className="ab-sheet-close" aria-label="닫기" onClick={() => setSelectedId(null)}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.5 2.5 L13.5 13.5 M13.5 2.5 L2.5 13.5" stroke={FOG_PIN_COLORS.ink} strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
              {selected.type === 'fog' ? (
                <>
                  <p className="ab-sheet-badge ab-badge-ember">AI {meta.nModels}개 모델 언급 0회 · {meta.week}주</p>
                  <h2 className="ab-sheet-name">{selected.info.name}</h2>
                  <p className="ab-sheet-meta">
                    {selected.info.cat} · {area.station}에서 {formatMeters(selected.info.dist)}
                  </p>
                  {selected.info.nearest && (
                    <p className="ab-sheet-nearest">
                      가장 가까운 AI 언급 가게 · <b>{selected.info.nearest.name}</b>{' '}
                      {formatMeters(selected.info.nearest.dist)}
                      {selected.info.nearest.inRadius ? '' : ' (반경 밖)'}
                    </p>
                  )}
                  <a
                    className="ab-sheet-link"
                    href={kakaoPlaceUrl(selected.info.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    카카오맵에서 보기 <span aria-hidden="true">↗</span>
                  </a>
                </>
              ) : (
                <>
                  <p className="ab-sheet-badge ab-badge-ink">
                    AI {meta.nModels}개 모델 중 {selected.ai.models}곳 언급
                    {selected.ai.rank ? ` · 최고 ${selected.ai.rank}위` : ''} · {meta.week}주
                  </p>
                  <h2 className="ab-sheet-name">{selected.ai.name}</h2>
                  <p className="ab-sheet-meta">
                    {selected.ai.cat} · {area.station}에서 {formatMeters(selected.ai.dist)}
                  </p>
                  <p className="ab-sheet-nearest">
                    {meta.nModels}개 모델 중 {selected.ai.models}곳만 이 가게를 불렀습니다.
                  </p>
                  <div className="ab-sheet-links">
                    <a
                      className="ab-sheet-link"
                      href={genrankEntityUrl(selected.ai.entityId)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GenRank 원문에서 보기 <span aria-hidden="true">↗</span>
                    </a>
                    <a
                      className="ab-sheet-link ab-sheet-link-quiet"
                      href={kakaoPlaceUrl(selected.ai.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      카카오맵 <span aria-hidden="true">↗</span>
                    </a>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </main>

      {methodOpen && (
        <MethodSheet
          meta={meta}
          areas={areas}
          area={area}
          kind={kind}
          table={table}
          onClose={() => setMethodOpen(false)}
        />
      )}
    </div>
  );
}

export function kindLabel(kind: Kind): string {
  return kind === 'cafe' ? '카페' : '음식점';
}
