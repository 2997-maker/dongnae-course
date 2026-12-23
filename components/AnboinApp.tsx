'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapStage, { type FlyTo } from './MapStage';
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
import {
  FREE_GUIDE_MESSAGE,
  describeLive,
  freeQuery,
  placesApiUrl,
  type FreeQuery,
  type LiveStatus,
} from '@/lib/anboin/live';
import { genrankEntityUrl, kakaoPlaceUrl } from '@/lib/links';
import type {
  AreaData,
  AreaSummary,
  DatasetMeta,
  Kind,
  LivePlacesResponse,
  LiveView,
  MethodRow,
  StageAiPin,
  StageFogPin,
} from '@/lib/anboin/types';

export type NationwideBrief = {
  week: string;
  weekStart: string;
  nModels: number;
  regions: number;
  sigungu: number;
  mentions: number;
  matched: number;
};

type Props = {
  area: AreaData;
  kind: Kind;
  areas: AreaSummary[];
  meta: DatasetMeta;
  initialSplit: number;
  initialSplitExplicit: boolean;
  initialPlace: string | null;
  initialFree: FreeQuery | null;
  kakaoKey: string;
  table: MethodRow[];
  nation: NationwideBrief;
};

const KINDS: { id: Kind; label: string }[] = [
  { id: 'cafe', label: '카페' },
  { id: 'dining', label: '음식점' },
];

type SelectedInfo =
  | {
      type: 'fog';
      id: string;
      name: string;
      cat: string;
      dist: number;
      nearest: { name: string; dist: number; inRadius?: boolean } | null;
    }
  | {
      type: 'ai';
      id: string;
      name: string;
      cat: string;
      dist: number;
      models: number;
      rank: number | null;
      entityId: string;
    };

export default function AnboinApp({
  area,
  kind,
  areas,
  meta,
  initialSplit,
  initialSplitExplicit,
  initialPlace,
  initialFree,
  kakaoKey,
  table,
  nation,
}: Props) {
  const kindData = area.kinds[kind];
  const [mode, setMode] = useState<'fixed' | 'free'>(initialFree ? 'free' : 'fixed');
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [freeKind, setFreeKind] = useState<Kind>(initialFree?.kind ?? kind);
  const freeKindRef = useRef(freeKind);
  freeKindRef.current = freeKind;
  const kindRef = useRef(kind);
  kindRef.current = kind;

  const [split, setSplit] = useState(initialSplit);
  const [selectedId, setSelectedId] = useState<string | null>(initialPlace);
  const [methodOpen, setMethodOpen] = useState(false);
  const [hintOn, setHintOn] = useState(false);

  const [freeView, setFreeView] = useState<LiveView | null>(() =>
    initialFree
      ? {
          center: { lat: initialFree.lat, lng: initialFree.lng },
          level: initialFree.level,
          bounds: {
            sw: { lat: initialFree.lat, lng: initialFree.lng },
            ne: { lat: initialFree.lat, lng: initialFree.lng },
          },
        }
      : null,
  );
  const freeViewRef = useRef<LiveView | null>(freeView);
  const [live, setLive] = useState<LivePlacesResponse | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>(initialFree ? 'loading' : 'idle');
  const [flyTo, setFlyTo] = useState<FlyTo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef(0);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeKind: Kind = mode === 'free' ? freeKind : kind;
  const activeKindLabel = activeKind === 'cafe' ? '카페' : '음식점';

  const stageRef = useRef<HTMLElement>(null);
  const splitRef = useRef(split);
  splitRef.current = split;
  const dragRef = useRef(false);
  const hintRunningRef = useRef(false);
  const mountedRef = useRef(false);

  // 진입 1회 힌트: 커튼이 42% → 56% → 42%로 살짝 움직여 "밀 수 있다"를 보여 준다.
  useEffect(() => {
    if (initialSplitExplicit || initialFree) return;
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
  }, [initialSplitExplicit, initialFree]);

  // 커튼 위치·선택 가게·자유 이동 시선을 주소창 쿼리로 반영(히스토리 추가 없이)
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (hintRunningRef.current) return;
    const timer = window.setTimeout(() => {
      if (mode === 'free' && freeView) {
        const query = freeQuery(freeView.center, freeView.level, freeKind, split, selectedId);
        window.history.replaceState(window.history.state, '', `/${query}`);
      } else {
        const query = shareQuery(split, selectedId);
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${query}`);
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [mode, split, selectedId, freeView, freeKind]);

  // 자유 이동 제목 갱신
  useEffect(() => {
    if (mode !== 'free' || typeof document === 'undefined') return;
    if (live && !live.tooWide && live.region) {
      document.title = `${live.region.name} ${activeKindLabel} — 현재 화면 ${live.total}곳 중 ${formatPct(live.pct)} 안 보임 · 안개 너머 가게`;
    }
  }, [mode, live, activeKindLabel]);

  const requestLive = useCallback((k: Kind, view: LiveView) => {
    // 지도 관성이 남아 연속으로 idle 이 오면 앞선 응답은 버리고 마지막 요청만 반영한다
    // (진행 중인 fetch 를 중단하면 네트워크 패널에 ERR_ABORTED 가 남으므로 취소하지 않는다)
    const seq = ++reqSeqRef.current;
    const ac = new AbortController();
    abortRef.current = ac;
    setLiveStatus('loading');
    fetch(placesApiUrl(k, view), { signal: ac.signal, headers: { Accept: 'application/json' } })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body || body.ok !== true) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body as LivePlacesResponse;
      })
      .then((body) => {
        if (seq !== reqSeqRef.current) return;
        setLive(body);
        setLiveStatus('ready');
      })
      .catch(() => {
        if (seq !== reqSeqRef.current) return;
        setLiveStatus('error');
      });
  }, []);

  const handleViewIdle = useCallback(
    (view: LiveView) => {
      freeViewRef.current = view;
      setFreeView(view);
      const enteringFree = modeRef.current !== 'free';
      const k = enteringFree ? kindRef.current : freeKindRef.current;
      if (enteringFree) {
        modeRef.current = 'free';
        setMode('free');
        freeKindRef.current = k;
        setFreeKind(k);
        setSelectedId(null);
        setLive(null);
      }
      requestLive(k, view);
    },
    [requestLive],
  );

  const switchFreeKind = (next: Kind) => {
    if (next === freeKindRef.current) return;
    freeKindRef.current = next;
    setFreeKind(next);
    setSelectedId(null);
    setLive(null);
    const view = freeViewRef.current;
    if (view) requestLive(next, view);
  };

  const onLocate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setToast('이 브라우저에서는 위치를 사용할 수 없습니다.');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        setFlyTo({ lat: pos.coords.latitude, lng: pos.coords.longitude, level: 4, nonce: Date.now() });
      },
      () => {
        setGeoBusy(false);
        setToast('위치 권한을 허용하면 지금 계신 곳의 안개 너머 가게를 보여 드립니다.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }, []);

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

  // ── 고정 동네 핀 ─────────────────────────────────────────────────────────
  const fixedPins = useMemo(() => {
    const ai: StageAiPin[] = kindData.ai.map((a) => ({
      id: a.id,
      name: a.name,
      lat: a.lat,
      lng: a.lng,
      models: a.models,
      rank: a.rank,
      cat: a.cat,
      entityId: a.entityId,
      dist: a.dist,
    }));
    const fog: StageFogPin[] = kindData.places.map((p) => {
      const info = fogPlaceInfo(kindData, p);
      return { id: info.id, name: info.name, lat: info.lat, lng: info.lng, cat: info.cat, dist: info.dist, nearest: info.nearest };
    });
    return { ai, fog };
  }, [kindData]);

  // ── 자유 이동 실시간 핀 ───────────────────────────────────────────────────
  const livePins = useMemo(() => {
    if (!live || live.tooWide || live.kind !== activeKind) return { ai: [] as StageAiPin[], fog: [] as StageFogPin[] };
    const ai: StageAiPin[] = live.aiPins.map((a) => ({
      id: a.id,
      name: a.name,
      lat: a.lat,
      lng: a.lng,
      models: a.models,
      rank: a.rank,
      cat: a.cat,
      entityId: a.entityId,
      dist: a.dist,
    }));
    const fog: StageFogPin[] = live.places
      .filter((p) => !p.ai)
      .map((p) => ({
        id: p.id,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        cat: p.cat,
        dist: p.dist,
        nearest: p.nearestAI,
      }));
    return { ai, fog };
  }, [live, activeKind]);

  const pins = mode === 'free' ? livePins : fixedPins;

  // ── 선택한 가게 ───────────────────────────────────────────────────────────
  const selectedFixed = useMemo<SelectedInfo | null>(() => {
    if (!selectedId) return null;
    const ai = kindData.ai.find((a) => a.id === selectedId);
    if (ai) {
      return {
        type: 'ai',
        id: ai.id,
        name: ai.name,
        cat: ai.cat,
        dist: ai.dist,
        models: ai.models,
        rank: ai.rank,
        entityId: ai.entityId,
      };
    }
    const idx = kindData.places.findIndex((p) => p[0] === selectedId);
    if (idx >= 0) {
      const info = fogPlaceInfo(kindData, kindData.places[idx]);
      return {
        type: 'fog',
        id: info.id,
        name: info.name,
        cat: info.cat,
        dist: info.dist as number,
        nearest: info.nearest,
      };
    }
    return null;
  }, [selectedId, kindData]);

  const selectedLive = useMemo<SelectedInfo | null>(() => {
    if (!selectedId || !live || live.tooWide || live.kind !== activeKind) return null;
    const ai = live.aiPins.find((a) => a.id === selectedId);
    if (ai) {
      return {
        type: 'ai',
        id: ai.id,
        name: ai.name,
        cat: ai.cat,
        dist: ai.dist,
        models: ai.models,
        rank: ai.rank,
        entityId: ai.entityId,
      };
    }
    const p = live.places.find((x) => x.id === selectedId && !x.ai);
    if (p) {
      return {
        type: 'fog',
        id: p.id,
        name: p.name,
        cat: p.cat,
        dist: p.dist,
        nearest: p.nearestAI ? { name: p.nearestAI.name, dist: p.nearestAI.dist } : null,
      };
    }
    return null;
  }, [selectedId, live, activeKind]);

  const selected = mode === 'free' ? selectedLive : selectedFixed;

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

  // ── 표시 수치 ─────────────────────────────────────────────────────────────
  const liveDesc = mode === 'free' ? describeLive(live, liveStatus, activeKindLabel, meta.week, meta.nModels) : null;
  const liveReady = mode === 'free' && live && !live.tooWide && liveStatus !== 'error';
  const aiCountShown: number | null = mode === 'free' ? (liveReady ? live!.aiCount : null) : kindData.aiCount;
  const fogCountShown: number | null = mode === 'free' ? (liveReady ? live!.invisible : null) : kindData.invisible;
  const tagsOn = aiCountShown !== null && fogCountShown !== null;

  const liveNote: { kind: 'loading' | 'guide' | 'error'; text: string } | null =
    mode !== 'free'
      ? null
      : liveStatus === 'error'
        ? { kind: 'error', text: '불러오지 못했어요 — 지도를 다시 움직여 주세요' }
        : live && live.tooWide
          ? { kind: 'guide', text: live.guide ?? FREE_GUIDE_MESSAGE }
          : liveStatus === 'loading' && !live
            ? { kind: 'loading', text: '불러오는 중…' }
            : liveStatus === 'loading' && live
              ? { kind: 'loading', text: '이 화면을 불러오는 중…' }
              : null;

  const placeMeta =
    mode === 'fixed' ? `${area.station}에서 ${formatMeters(selected?.dist ?? 0)}` : `현재 화면 중심에서 ${formatMeters(selected?.dist ?? 0)}`;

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
                href={viewPath(item.id, activeKind)}
                className="ab-area"
                data-active={mode === 'fixed' && item.id === area.id}
                aria-current={mode === 'fixed' && item.id === area.id ? 'page' : undefined}
              >
                {item.name}
              </Link>
            ))}
          </div>
          <div className="ab-kinds" role="group" aria-label="업종">
            {KINDS.map((item) =>
              mode === 'free' ? (
                <button
                  key={item.id}
                  type="button"
                  className="ab-kind"
                  data-active={item.id === activeKind}
                  aria-pressed={item.id === activeKind}
                  onClick={() => switchFreeKind(item.id)}
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.id}
                  href={viewPath(area.id, item.id)}
                  className="ab-kind"
                  data-active={item.id === kind}
                  aria-current={item.id === kind ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ),
            )}
          </div>
        </nav>

        {mode === 'fixed' ? (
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
        ) : (
          <section className="ab-stat" aria-label="핵심 수치" data-live={liveStatus}>
            <p className="ab-eyebrow">{liveDesc!.eyebrow}</p>
            {liveDesc!.pctText ? (
              <p className="ab-bigline">
                <strong className="ab-pct">{liveDesc!.pctText}</strong>
                <span className="ab-bigtext">
                  {liveDesc!.bigtext}
                  <em> 안 보임</em>
                </span>
              </p>
            ) : (
              <p className="ab-bigline">
                <span className="ab-bigtext ab-bigtext-lead">{liveDesc!.bigtext}</span>
              </p>
            )}
            <p className="ab-insight">{liveDesc!.insight}</p>
          </section>
        )}

        <div className="ab-legend" aria-hidden="true">
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ink" /> AI가 본 곳 <b>{aiCountShown === null ? '—' : `${aiCountShown}곳`}</b>
          </span>
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ember" /> 안개 너머 <b>{fogCountShown === null ? '—' : `${fogCountShown}곳`}</b>
          </span>
        </div>

        <p className="ab-howto">지도를 움직이면 그 동네를 실시간으로 불러옵니다. 커튼을 왼쪽으로 밀어 안개를 걷어 보세요.</p>

        <footer className="ab-panel-foot">
          <button type="button" className="ab-foot-link" onClick={() => setMethodOpen(true)}>
            측정 방법과 한계
          </button>
          <p className="ab-credit">
            출처: {meta.source} · {meta.week}주({meta.weekStart}) 측정 · 카카오 로컬 {meta.kakaoFetchedAt} 조회
          </p>
        </footer>
      </aside>

      <main className="ab-stage" ref={stageRef} data-split={Math.round(split)} data-mode={mode} aria-label={`${mode === 'free' ? '자유 이동' : `${area.station} 반경 ${meta.radiusM}m`} ${activeKindLabel} 지도`}>
        <MapStage
          anchor={{ lat: area.lat, lng: area.lng, station: area.station }}
          initialCenter={initialFree ? { lat: initialFree.lat, lng: initialFree.lng } : null}
          initialLevel={initialFree ? initialFree.level : null}
          ai={pins.ai}
          fog={pins.fog}
          selectedId={selected ? selected.id : null}
          onSelect={onSelect}
          onClear={onClear}
          split={split}
          splitRef={splitRef}
          kakaoKey={kakaoKey}
          onViewIdle={handleViewIdle}
          flyTo={flyTo}
        />

        <div className="ab-fog" data-alpha={fog.alpha} data-blur={fog.blur} data-revealed={fog.reveal > 0.05} aria-hidden="true">
          <span className="ab-fog-edge" />
          <span className="ab-fog-drift" />
        </div>

        {tagsOn && (
          <>
            <div className="ab-tag ab-tag-ai" style={{ right: aiTagRight }}>
              <i className="ab-dot ab-dot-ink" /> AI가 본 곳 <b>{aiCountShown}곳</b>
            </div>
            <div className="ab-tag ab-tag-fog" style={{ left: fogTagLeft }}>
              <i className="ab-dot ab-dot-ember" /> 안개 너머 <b>{fogCountShown}곳</b>
            </div>
          </>
        )}

        {liveNote && (
          <div className="ab-live-note" data-kind={liveNote.kind} role="status">
            {liveNote.text}
          </div>
        )}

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

        <button
          type="button"
          className="ab-geo"
          onClick={onLocate}
          aria-label="내 위치의 안개 너머 가게 보기"
          data-busy={geoBusy}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="3.4" stroke={FOG_PIN_COLORS.ink} strokeWidth="1.6" />
            <path
              d="M8 1.1 V3.8 M8 12.2 V14.9 M1.1 8 H3.8 M12.2 8 H14.9"
              stroke={FOG_PIN_COLORS.ink}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span>{geoBusy ? '찾는 중…' : '내 위치'}</span>
        </button>

        <button type="button" className="ab-stage-credit" onClick={() => setMethodOpen(true)}>
          출처: {meta.source} · {meta.week}주 측정
        </button>

        {toast && (
          <div className="ab-toast" role="status">
            {toast}
          </div>
        )}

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
                  <h2 className="ab-sheet-name">{selected.name}</h2>
                  <p className="ab-sheet-meta">
                    {selected.cat} · {placeMeta}
                  </p>
                  {selected.nearest && (
                    <p className="ab-sheet-nearest">
                      가장 가까운 AI 언급 가게 · <b>{selected.nearest.name}</b>{' '}
                      {formatMeters(selected.nearest.dist)}
                      {selected.nearest.inRadius === false ? ' (반경 밖)' : ''}
                    </p>
                  )}
                  <a
                    className="ab-sheet-link"
                    href={kakaoPlaceUrl(selected.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    카카오맵에서 보기 <span aria-hidden="true">↗</span>
                  </a>
                </>
              ) : (
                <>
                  <p className="ab-sheet-badge ab-badge-ink">
                    AI {meta.nModels}개 모델 중 {selected.models}곳 언급
                    {selected.rank ? ` · 최고 ${selected.rank}위` : ''} · {meta.week}주
                  </p>
                  <h2 className="ab-sheet-name">{selected.name}</h2>
                  <p className="ab-sheet-meta">
                    {selected.cat} · {placeMeta}
                  </p>
                  <p className="ab-sheet-nearest">
                    {meta.nModels}개 모델 중 {selected.models}곳만 이 가게를 불렀습니다.
                  </p>
                  <div className="ab-sheet-links">
                    <a
                      className="ab-sheet-link"
                      href={genrankEntityUrl(selected.entityId)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GenRank 원문에서 보기 <span aria-hidden="true">↗</span>
                    </a>
                    <a
                      className="ab-sheet-link ab-sheet-link-quiet"
                      href={kakaoPlaceUrl(selected.id)}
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
          nation={nation}
          onClose={() => setMethodOpen(false)}
        />
      )}
    </div>
  );
}

export function kindLabel(kind: Kind): string {
  return kind === 'cafe' ? '카페' : '음식점';
}
