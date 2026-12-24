'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapStage, { type FlyTo } from './MapStage';
import MethodSheet from './MethodSheet';
import KeepSheet from './KeepSheet';
import StoreRow, { rowToKept, type RowStore } from './StoreRow';
import SnapshotPreview from './SnapshotPreview';
import {
  FOG_PIN_COLORS,
  SPLIT_DEFAULT,
  SPLIT_MAX,
  SPLIT_MIN,
  clampSplit,
  fogForSplit,
  formatMeters,
  formatPct,
  stepSplit,
} from '@/lib/anboin/model';
import {
  BACK_TO_SEONGSU_LABEL,
  CLEAR_QUERY_LABEL,
  DEFAULT_CENTER,
  FREE_GUIDE_MESSAGE,
  LIVE_ERROR_BODY,
  LIVE_ERROR_TITLE,
  RETRY_LABEL,
  SEARCH_EMPTY_BODY,
  SEARCH_EMPTY_TITLE,
  SEARCH_ERROR_TITLE,
  SLOW_RESPONSE_MS,
  SLOW_RESPONSE_TEXT,
  SLOW_SEARCH_TEXT,
  ZOOM_OUT_LABEL,
  autoLevelForWidth,
  describeLive,
  freeQuery,
  isEmptyLive,
  placesApiUrl,
  searchApiUrl,
  type LiveStatus,
} from '@/lib/anboin/live';
import { placePath } from '@/lib/anboin/place';
import { MAX_SPAN_M, spanMeters } from '@/lib/places/core';
import {
  KEEP_STORAGE_KEY,
  absoluteShareUrl,
  copyText,
  emptyKeep,
  isSaved,
  isVisited,
  keepCounts,
  keepStatusLine,
  parseKeep,
  serializeKeep,
  toggleSaved,
  toggleVisited,
  type KeepState,
} from '@/lib/anboin/keep';
import {
  OPENING_COPY,
  SNAPSHOT_ANCHOR_M,
  TARGET_MOMENT,
  distanceFromSnapshot,
  snapshotAreaSummary,
  type FirstSnapshot,
  type SnapshotKind,
} from '@/lib/anboin/copy';
import { genrankEntityUrl, genrankLeafRegionUrl, kakaoPlaceUrl } from '@/lib/links';
import type {
  DatasetMeta,
  Kind,
  LivePlacesResponse,
  LiveView,
  MethodRow,
  SearchResponse,
  SearchResult,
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
  /** 처음 업종 (URL `?kind=` 또는 옛 동네 별칭 경로) */
  kind: Kind;
  meta: DatasetMeta;
  /** 첫 화면(서버 렌더)에 바로 보여 줄 실측 스냅샷 — 공유 URL 좌표로 열면 null */
  snapshot: FirstSnapshot | null;
  initialCenter: { lat: number; lng: number };
  /** URL 에 z 가 명시됐을 때만 숫자 — 아니면 화면 폭에 맞는 기본 레벨 */
  initialLevel: number | null;
  initialSplit: number;
  initialSplitExplicit: boolean;
  initialPlace: string | null;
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
      lat: number;
      lng: number;
      nearest: { name: string; dist: number; inRadius?: boolean } | null;
    }
  | {
      type: 'ai';
      id: string;
      name: string;
      cat: string;
      dist: number;
      lat: number;
      lng: number;
      models: number;
      rank: number | null;
      entityId: string;
    };

type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

type ListData = {
  key: 'live' | 'snapshot';
  eyebrow: string;
  title: string;
  ai: RowStore[];
  fog: RowStore[];
  aiCount: number;
  invisible: number;
  total: number;
  regionUrl: string | null;
};

const LIST_ROW_LIMIT = 8;

/** 요청이 오래 걸리면(기본 1.2s) true — 기존 데이터를 유지한 채 얇은 안내 배너를 띄우는 데 쓴다 */
function useSlowFlag(loading: boolean, ms: number = SLOW_RESPONSE_MS): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), ms);
    return () => window.clearTimeout(timer);
  }, [loading, ms]);
  return slow;
}

function snapshotToList(snap: FirstSnapshot, sk: SnapshotKind): ListData {
  const area = `${snap.district} ${snap.areaName}`;
  return {
    key: 'snapshot',
    eyebrow: `${snap.station} 반경 ${snap.radiusM}m · ${sk.label} ${sk.total}곳 · ${snap.week}주 실측`,
    title: `${snap.areaName} ${sk.label} ${sk.total}곳 중 ${sk.invisible}곳(${formatPct(sk.pct)})이 안개 너머`,
    ai: sk.aiStores.map((s) => ({
      id: s.id,
      name: s.name,
      cat: s.cat,
      type: 'ai' as const,
      kind: sk.kind,
      week: snap.week,
      area,
      models: s.models,
      rank: s.rank,
      entityId: s.entityId,
      lat: s.lat,
      lng: s.lng,
      dist: s.dist,
    })),
    fog: sk.fogStores.map((s) => ({
      id: s.id,
      name: s.name,
      cat: s.cat,
      type: 'fog' as const,
      kind: sk.kind,
      week: snap.week,
      area,
      models: 0,
      rank: null,
      entityId: null,
      lat: s.lat,
      lng: s.lng,
      dist: s.dist,
      nearest: s.nearest,
    })),
    aiCount: sk.aiCount,
    invisible: sk.invisible,
    total: sk.total,
    regionUrl: sk.regionUrl,
  };
}

function liveToList(live: LivePlacesResponse, kind: Kind, kindLabel: string): ListData {
  const area = live.region ? `${live.region.sido} ${live.region.name}` : null;
  const ai: RowStore[] = [...live.aiPins]
    .sort((a, b) => b.models - a.models || (a.rank ?? 99) - (b.rank ?? 99) || a.dist - b.dist)
    .slice(0, LIST_ROW_LIMIT)
    .map((a) => ({
      id: a.id,
      name: a.name,
      cat: a.cat,
      type: 'ai' as const,
      kind,
      week: live.week,
      area,
      models: a.models,
      rank: a.rank,
      entityId: a.entityId,
      lat: a.lat,
      lng: a.lng,
      dist: a.dist,
    }));
  const fog: RowStore[] = live.places
    .filter((p) => !p.ai)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, LIST_ROW_LIMIT)
    .map((p) => ({
      id: p.id,
      name: p.name,
      cat: p.cat,
      type: 'fog' as const,
      kind,
      week: live.week,
      area,
      models: 0,
      rank: null,
      entityId: null,
      lat: p.lat,
      lng: p.lng,
      dist: p.dist,
      nearest: p.nearestAI ? { name: p.nearestAI.name, dist: p.nearestAI.dist } : null,
    }));
  return {
    key: 'live',
    eyebrow: `${area ?? '현재 화면'} · ${kindLabel} ${live.total}곳 · ${live.week}주`,
    title:
      live.total === 0
        ? `이 화면엔 ${kindLabel}가 0곳이에요`
        : `이 화면 ${kindLabel} ${live.total}곳 중 ${live.invisible}곳(${formatPct(live.pct)})이 안개 너머`,
    ai,
    fog,
    aiCount: live.aiCount,
    invisible: live.invisible,
    total: live.total,
    regionUrl: live.region?.leaf ? genrankLeafRegionUrl(live.region.leaf, live.region.slug) : null,
  };
}

export default function AnboinApp({
  kind,
  meta,
  snapshot,
  initialCenter,
  initialLevel,
  initialSplit,
  initialSplitExplicit,
  initialPlace,
  kakaoKey,
  table,
  nation,
}: Props) {
  const [activeKind, setActiveKind] = useState<Kind>(kind);
  const activeKindRef = useRef(activeKind);
  activeKindRef.current = activeKind;
  const activeKindLabel = activeKind === 'cafe' ? '카페' : '음식점';

  const [split, setSplit] = useState(initialSplit);
  const [selectedId, setSelectedId] = useState<string | null>(initialPlace);
  const [methodOpen, setMethodOpen] = useState(false);
  const [hintOn, setHintOn] = useState(false);
  /** 하단 실측 목록 시트 — 첫 화면부터 열어 둔다(접기 가능) */
  const [listOpen, setListOpen] = useState(true);

  const [view, setView] = useState<LiveView | null>(null);
  const viewRef = useRef<LiveView | null>(null);
  const [live, setLive] = useState<LivePlacesResponse | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('loading');
  /** 1.2초 넘게 기다리는 중이면 true — 기존 데이터는 그대로 두고 얇은 안내 배너를 띄운다 */
  const liveSlow = useSlowFlag(liveStatus === 'loading');
  const [flyTo, setFlyTo] = useState<FlyTo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef(0);

  // ── 저장(찜)·가봤어요 — localStorage 영속화 ───────────────────────────────
  const [keep, setKeep] = useState<KeepState>(() => emptyKeep());
  const keepLoadedRef = useRef(false);
  const [keepOpen, setKeepOpen] = useState(false);
  const counts = keepCounts(keep);

  useEffect(() => {
    try {
      setKeep(parseKeep(window.localStorage.getItem(KEEP_STORAGE_KEY)));
    } catch {
      /* storage unavailable */
    }
    keepLoadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!keepLoadedRef.current) return;
    try {
      window.localStorage.setItem(KEEP_STORAGE_KEY, serializeKeep(keep));
    } catch {
      /* storage unavailable */
    }
  }, [keep]);

  const handleToggleSaved = (store: RowStore) => {
    const wasSaved = isSaved(keep, store.id);
    const next = toggleSaved(keep, rowToKept(store));
    setKeep(next);
    setToast(wasSaved ? `${store.name} 저장을 해제했어요` : `${store.name} 저장했어요`);
  };

  const handleToggleVisited = (store: RowStore) => {
    const wasVisited = isVisited(keep, store.id);
    const next = toggleVisited(keep, rowToKept(store));
    setKeep(next);
    setToast(wasVisited ? `${store.name} 가봤어요를 해제했어요` : `${store.name} 가봤어요 ✓`);
  };

  // ── 검색창 ────────────────────────────────────────────────────────────────
  const [queryText, setQueryText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchStatus, setSearchStatus] = useState<SearchStatus>('idle');
  const searchSlow = useSlowFlag(searchStatus === 'loading');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const searchSeqRef = useRef(0);
  const searchDebounceRef = useRef(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const stageRef = useRef<HTMLElement>(null);
  const splitRef = useRef(split);
  splitRef.current = split;
  const dragRef = useRef(false);
  const hintRunningRef = useRef(false);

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

  // 커튼 위치·선택 가게·업종·지도 시선을 주소창 쿼리로 반영(히스토리 추가 없이)
  useEffect(() => {
    if (!view || hintRunningRef.current) return;
    const timer = window.setTimeout(() => {
      const query = freeQuery(view.center, view.level, activeKind, split, selectedId);
      window.history.replaceState(window.history.state, '', `/${query}`);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [view, activeKind, split, selectedId]);

  const requestLive = useCallback((k: Kind, v: LiveView) => {
    // 지도 관성이 남아 연속으로 idle 이 오면 앞선 응답은 버리고 마지막 요청만 반영한다
    // (진행 중인 fetch 를 중단하면 네트워크 패널에 ERR_ABORTED 가 남으므로 취소하지 않는다)
    const seq = ++reqSeqRef.current;
    const ac = new AbortController();
    abortRef.current = ac;
    setLiveStatus('loading');
    fetch(placesApiUrl(k, v), { signal: ac.signal, headers: { Accept: 'application/json' } })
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
    (next: LiveView) => {
      viewRef.current = next;
      setView(next);
      requestLive(activeKindRef.current, next);
    },
    [requestLive],
  );

  const switchKind = (next: Kind) => {
    if (next === activeKindRef.current) return;
    activeKindRef.current = next;
    setActiveKind(next);
    setSelectedId(null);
    setLive(null);
    const v = viewRef.current;
    if (v) requestLive(next, v);
  };

  const flyToPlace = useCallback((lat: number, lng: number) => {
    const width = stageRef.current?.clientWidth || 390;
    setFlyTo({ lat, lng, level: autoLevelForWidth(width), nonce: Date.now() });
  }, []);

  /** 오류 상태의 `다시 시도` — 마지막 화면 그대로 다시 조회 */
  const retryLive = useCallback(() => {
    const v = viewRef.current;
    if (v) requestLive(activeKindRef.current, v);
  }, [requestLive]);

  /** 빈 결과 상태의 `성수로 돌아가기` */
  const goSeongsu = useCallback(() => {
    setSelectedId(null);
    flyToPlace(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng);
  }, [flyToPlace]);

  /** 빈 결과 상태의 `지도 축소` — 한 단계 넓게(3km 조회 한도를 넘으면 안내 토스트) */
  const zoomOut = useCallback(() => {
    const v = viewRef.current;
    if (!v) return;
    const span = spanMeters({
      swLat: v.bounds.sw.lat,
      swLng: v.bounds.sw.lng,
      neLat: v.bounds.ne.lat,
      neLng: v.bounds.ne.lng,
    });
    if (Math.max(span.w, span.h) * 2 > MAX_SPAN_M) {
      setToast('더 넓히면 한 화면에 셀 수 있는 범위(3km)를 넘어요 — 역·동네·주소로 다른 곳을 검색해 보세요');
      return;
    }
    setFlyTo({ lat: v.center.lat, lng: v.center.lng, level: Math.min(v.level + 1, 8), nonce: Date.now() });
  }, []);

  const onLocate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setToast('이 브라우저에서는 위치를 사용할 수 없습니다.');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        setSelectedId(null);
        flyToPlace(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setGeoBusy(false);
        setToast('위치 권한을 허용하면 지금 계신 곳의 안개 너머 가게를 보여 드립니다.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }, [flyToPlace]);

  // ── 검색: 자동완성(/api/search) → 고르면 지도 이동 + 실시간 /api/places ───
  const runSearch = useCallback((raw: string) => {
    const q = raw.replace(/\s+/g, ' ').trim();
    const seq = ++searchSeqRef.current;
    if (!q) {
      setResults([]);
      setSearchStatus('idle');
      return;
    }
    setSearchStatus('loading');
    fetch(searchApiUrl(q), { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body || body.ok !== true) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body as SearchResponse;
      })
      .then((body) => {
        if (seq !== searchSeqRef.current) return;
        setResults(Array.isArray(body.results) ? body.results : []);
        setSearchStatus('ready');
        setActiveIndex(0);
      })
      .catch(() => {
        if (seq !== searchSeqRef.current) return;
        setResults([]);
        setSearchStatus('error');
      });
  }, []);

  const chooseResult = useCallback(
    (r: SearchResult) => {
      if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
      searchSeqRef.current += 1;
      setQueryText(r.name);
      setSearchOpen(false);
      setResults([]);
      setSearchStatus('idle');
      setSelectedId(null);
      flyToPlace(r.lat, r.lng);
    },
    [flyToPlace],
  );

  const onQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQueryText(value);
    const q = value.trim();
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    if (!q) {
      searchSeqRef.current += 1;
      setResults([]);
      setSearchStatus('idle');
      setSearchOpen(false);
      return;
    }
    setSearchOpen(true);
    searchDebounceRef.current = window.setTimeout(() => runSearch(value), 220);
  };

  const onQueryKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) => {
        if (e.key === 'ArrowDown') return (prev + 1) % results.length;
        return (prev - 1 + results.length) % results.length;
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = queryText.trim();
      if (!q) return;
      if (results.length > 0) {
        chooseResult(results[Math.min(activeIndex, results.length - 1)] ?? results[0]);
      } else if (searchStatus !== 'loading') {
        if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
        setSearchOpen(true);
        runSearch(q);
      }
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  };

  /** 빈 검색 결과·검색 오류 상태의 `검색어 지우기` */
  const clearQuery = useCallback(() => {
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    searchSeqRef.current += 1;
    setQueryText('');
    setResults([]);
    setSearchStatus('idle');
    setSearchOpen(false);
  }, []);

  // 검색창 바깥을 누르면 목록을 닫는다
  useEffect(() => {
    if (!searchOpen) return;
    const onDown = (e: PointerEvent) => {
      const wrap = searchWrapRef.current;
      if (wrap && e.target instanceof Node && wrap.contains(e.target)) return;
      setSearchOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [searchOpen]);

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

  // ── 실시간 핀 ─────────────────────────────────────────────────────────────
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

  // ── 선택한 가게 ───────────────────────────────────────────────────────────
  const selected = useMemo<SelectedInfo | null>(() => {
    if (!selectedId || !live || live.tooWide || live.kind !== activeKind) return null;
    const ai = live.aiPins.find((a) => a.id === selectedId);
    if (ai) {
      return {
        type: 'ai',
        id: ai.id,
        name: ai.name,
        cat: ai.cat,
        dist: ai.dist,
        lat: ai.lat,
        lng: ai.lng,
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
        lat: p.lat,
        lng: p.lng,
        nearest: p.nearestAI ? { name: p.nearestAI.name, dist: p.nearestAI.dist } : null,
      };
    }
    return null;
  }, [selectedId, live, activeKind]);

  const selectedRow: RowStore | null = useMemo(() => {
    if (!selected) return null;
    const week = live && live.kind === activeKind ? live.week : meta.week;
    const area = live && !live.tooWide ? live.region?.name ?? null : snapshot ? snapshot.areaName : null;
    if (selected.type === 'ai') {
      return {
        id: selected.id,
        name: selected.name,
        cat: selected.cat,
        type: 'ai',
        kind: activeKind,
        week,
        area,
        models: selected.models,
        rank: selected.rank,
        entityId: selected.entityId,
        lat: selected.lat,
        lng: selected.lng,
        dist: selected.dist,
      };
    }
    return {
      id: selected.id,
      name: selected.name,
      cat: selected.cat,
      type: 'fog',
      kind: activeKind,
      week,
      area,
      models: 0,
      rank: null,
      entityId: null,
      lat: selected.lat,
      lng: selected.lng,
      dist: selected.dist,
      nearest: selected.nearest,
    };
  }, [selected, live, meta.week, activeKind, snapshot]);

  const onSelect = useCallback((id: string) => setSelectedId(id), []);
  const onClear = useCallback(() => setSelectedId(null), []);

  // ── 첫 화면 실측 스냅샷 (서버 렌더 · 실시간 응답 도착 전) ──────────────────
  const snapshotKind = useMemo(() => {
    if (!snapshot) return null;
    if (view && distanceFromSnapshot(snapshot, view.center) > SNAPSHOT_ANCHOR_M) return null;
    return snapshot.kinds[activeKind] ?? null;
  }, [snapshot, view, activeKind]);

  const liveReady = Boolean(live && !live.tooWide && live.kind === activeKind && liveStatus !== 'error');
  const showSnapshot = !live && snapshotKind !== null;
  /** 화면 안 0곳(빈 결과) — 명확한 이유와 `성수로 돌아가기`·`지도 축소`·`검색어 지우기` 버튼을 보여 준다 */
  const liveEmpty = Boolean(live && isEmptyLive(live, liveStatus) && live.kind === activeKind);
  /** 네트워크·API 실패 — `가게 정보를 가져오지 못했어요` + `다시 시도` */
  const showLiveError = liveStatus === 'error';

  useEffect(() => {
    if (liveEmpty) setListOpen(true);
  }, [liveEmpty]);

  const liveDesc = describeLive(live, liveStatus, activeKindLabel, meta.week, meta.nModels);
  const snapshotStat =
    showSnapshot && snapshotKind && snapshot
      ? {
          eyebrow: `${snapshot.areaName} 일대 · ${snapshotKind.label} ${snapshotKind.total}곳 · ${snapshot.week}주 실측`,
          pctText: formatPct(snapshotKind.pct),
          bigtext: `${snapshot.areaName} 일대 ${snapshotKind.label} ${snapshotKind.total}곳 중`,
          pinsNote: `AI가 본 곳 ${snapshotKind.aiCount}곳 · 안개 너머 ${snapshotKind.invisible}곳${
            snapshotKind.fourWeek ? ` · 4주 누적 ${formatPct(snapshotKind.fourWeek.pct)}` : ''
          }`,
          insight: `${snapshot.nModels}개 모델이 이번 주 이름을 부른 곳은 ${snapshotKind.aiCount}곳. 나머지 ${snapshotKind.invisible}곳은 안개 너머에 있습니다. 지도를 움직이면 지금 화면 기준으로 바로 다시 셉니다.`,
        }
      : null;
  const stat = snapshotStat ?? liveDesc;

  // 제목 갱신 — 어디서든 "지역 카페 — 현재 화면 N곳 중 X% 안 보임"
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (showSnapshot && snapshotKind && snapshot) {
      document.title = `${snapshot.areaName} ${snapshotKind.label} — ${snapshotKind.total}곳 중 ${formatPct(snapshotKind.pct)} 안 보임 · 안개 너머 가게`;
      return;
    }
    if (live && !live.tooWide && live.total > 0 && liveStatus === 'ready') {
      const where = live.region ? `${live.region.name} ` : '';
      document.title = `${where}${activeKindLabel} — 현재 화면 ${live.total}곳 중 ${formatPct(live.pct)} 안 보임 · 안개 너머 가게`;
    }
  }, [showSnapshot, snapshotKind, snapshot, live, liveStatus, activeKindLabel]);

  const fog = fogForSplit(split);
  const stageStyle = {
    '--split': `${split}%`,
    '--fog-alpha': String(fog.alpha),
    '--fog-blur': `${fog.blur}px`,
  } as React.CSSProperties;

  const aiTagRight = `calc(${100 - split}% + 10px)`;
  const fogTagLeft = `calc(${split}% + 10px)`;

  // ── 표시 수치 ─────────────────────────────────────────────────────────────
  const aiCountShown: number | null = showSnapshot && snapshotKind ? snapshotKind.aiCount : liveReady ? live!.aiCount : null;
  const fogCountShown: number | null =
    showSnapshot && snapshotKind ? snapshotKind.invisible : liveReady ? live!.invisible : null;
  const tagsOn = aiCountShown !== null && fogCountShown !== null;

  const liveNote: { kind: 'loading' | 'guide'; text: string } | null =
    showSnapshot || showLiveError
      ? null
      : live && live.tooWide
        ? { kind: 'guide', text: live.guide ?? FREE_GUIDE_MESSAGE }
        : liveStatus === 'loading' && !liveSlow
          ? { kind: 'loading', text: '이 화면을 세는 중…' }
          : null;

  // ── 하단 시트: 가게 시트(선택) 또는 실측 목록 시트 ───────────────────────
  const listData: ListData | null = useMemo(() => {
    if (liveReady && live) return liveToList(live, activeKind, activeKindLabel);
    if (showSnapshot && snapshot && snapshotKind) return snapshotToList(snapshot, snapshotKind);
    return null;
  }, [liveReady, live, activeKind, activeKindLabel, showSnapshot, snapshot, snapshotKind]);

  const sheetMode: 'store' | 'list' | null = selected ? 'store' : listOpen ? 'list' : null;

  const shareFor = async (placeId?: string | null) => {
    const center = viewRef.current?.center ?? view?.center ?? initialCenter;
    const level =
      viewRef.current?.level ?? initialLevel ?? autoLevelForWidth(stageRef.current?.clientWidth || 390);
    const query = freeQuery(center, level, activeKindRef.current, splitRef.current, placeId ?? null);
    const url = absoluteShareUrl(window.location.origin, query);
    const ok = await copyText(url);
    setToast(ok ? '공유 링크를 복사했어요' : '링크를 복사하지 못했어요 — 주소창의 주소를 복사해 주세요');
  };

  const handleShowOnMap = (store: RowStore) => {
    setKeepOpen(false);
    if (store.kind !== activeKindRef.current) switchKind(store.kind);
    if (typeof store.lat === 'number' && typeof store.lng === 'number') {
      setSelectedId(store.id);
      flyToPlace(store.lat, store.lng);
      setToast(`${store.name} 위치로 지도를 옮겼어요`);
    }
  };

  const placeMeta = `현재 화면 중심에서 ${formatMeters(selected?.dist ?? 0)}`;
  const searchListVisible = searchOpen && queryText.trim() !== '';
  const activeOptionId = searchListVisible && results.length ? `ab-sr-${activeIndex}` : undefined;
  const savedSelected = selected ? isSaved(keep, selected.id) : false;
  const visitedSelected = selected ? isVisited(keep, selected.id) : false;

  const rowProps = (s: RowStore) => ({
    store: s,
    nModels: meta.nModels,
    saved: isSaved(keep, s.id),
    visited: isVisited(keep, s.id),
    onToggleSaved: handleToggleSaved,
    onToggleVisited: handleToggleVisited,
  });

  return (
    <div className="ab-app" style={stageStyle}>
      <aside className="ab-panel">
        <div className="ab-brandrow">
          <Link href="/" className="ab-brand">
            {meta.service}
          </Link>
          <div className="ab-brand-acts">
            <button
              type="button"
              className="ab-keepbtn"
              onClick={() => setKeepOpen(true)}
              aria-label={`저장 ${counts.saved} · 방문 ${counts.visited} — 저장한 가게 보기`}
            >
              저장 {counts.saved} · 방문 {counts.visited}
            </button>
            <button type="button" className="ab-method-btn" onClick={() => setMethodOpen(true)}>
              방법
            </button>
          </div>
        </div>
        <p className="ab-sub">{meta.subtitle}</p>

        <div className="ab-searchrow">
          <div className="ab-search" ref={searchWrapRef}>
            <svg className="ab-search-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10.6 10.6 L14.2 14.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              className="ab-search-input"
              value={queryText}
              onChange={onQueryChange}
              onKeyDown={onQueryKeyDown}
              onFocus={() => {
                if (queryText.trim() && results.length > 0) setSearchOpen(true);
              }}
              placeholder="역·동네·주소 검색"
              aria-label="역·동네·주소 검색"
              role="combobox"
              aria-expanded={searchListVisible}
              aria-controls="ab-search-list"
              aria-autocomplete="list"
              aria-activedescendant={activeOptionId}
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
            />
            {searchListVisible && (
              <ul id="ab-search-list" className="ab-search-list" role="listbox" aria-label="검색 결과">
                {searchStatus === 'loading' && (
                  <li className="ab-search-msg" data-state={searchSlow ? 'slow' : 'loading'}>
                    {searchSlow ? SLOW_SEARCH_TEXT : '검색 중…'}
                  </li>
                )}
                {searchStatus === 'error' && (
                  <li className="ab-search-msg ab-search-state" data-state="error">
                    <strong className="ab-search-state-title">{SEARCH_ERROR_TITLE}</strong>
                    <span className="ab-search-state-body">검색 결과를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</span>
                    <button type="button" className="ab-search-action" onClick={() => runSearch(queryText)}>
                      {RETRY_LABEL}
                    </button>
                  </li>
                )}
                {searchStatus === 'ready' && results.length === 0 && (
                  <li className="ab-search-msg ab-search-state" data-state="empty">
                    <strong className="ab-search-state-title">{SEARCH_EMPTY_TITLE}</strong>
                    <span className="ab-search-state-body">{SEARCH_EMPTY_BODY}</span>
                    <button type="button" className="ab-search-action" onClick={clearQuery}>
                      {CLEAR_QUERY_LABEL}
                    </button>
                  </li>
                )}
                {results.map((r, i) => (
                  <li key={r.id} role="option" aria-selected={i === activeIndex} id={`ab-sr-${i}`}>
                    <button
                      type="button"
                      className="ab-sr-item"
                      data-active={i === activeIndex ? 'true' : 'false'}
                      onPointerEnter={() => setActiveIndex(i)}
                      onClick={() => chooseResult(r)}
                    >
                      <span className="ab-sr-name">{r.name}</span>
                      <span className="ab-sr-meta">
                        {r.category}
                        {r.address && r.type !== 'region' ? ` · ${r.address}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ab-kinds" role="group" aria-label="업종">
            {KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="ab-kind"
                data-active={item.id === activeKind}
                aria-pressed={item.id === activeKind}
                onClick={() => switchKind(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <section
          className="ab-stat"
          aria-label="핵심 수치"
          data-live={liveStatus}
          data-source={snapshotStat ? 'snapshot' : 'live'}
          data-empty={liveEmpty ? 'true' : 'false'}
          data-slow={liveSlow && liveStatus === 'loading' ? 'true' : 'false'}
        >
          <p className="ab-eyebrow">{stat.eyebrow}</p>
          {stat.pctText ? (
            <p className="ab-bigline">
              <strong className="ab-pct">{stat.pctText}</strong>
              <span className="ab-bigtext">
                {stat.bigtext}
                <em> 안 보임</em>
              </span>
            </p>
          ) : (
            <p className="ab-bigline">
              <span className="ab-bigtext ab-bigtext-lead">{stat.bigtext}</span>
            </p>
          )}
          {stat.pinsNote && <p className="ab-pinsnote">{stat.pinsNote}</p>}
          <p className="ab-insight">{stat.insight}</p>
        </section>

        <div className="ab-legend" aria-hidden="true">
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ink" /> AI가 본 곳 <b>{aiCountShown === null ? '—' : `${aiCountShown}곳`}</b>
          </span>
          <span className="ab-leg">
            <i className="ab-dot ab-dot-ember" /> 안개 너머 <b>{fogCountShown === null ? '—' : `${fogCountShown}곳`}</b>
          </span>
        </div>

        <p className="ab-howto">지도를 움직이거나 역·동네·주소를 검색해 보세요. 커튼을 왼쪽으로 밀어 안개를 걷어 보세요.</p>

        <footer className="ab-panel-foot">
          <button type="button" className="ab-foot-link" onClick={() => setMethodOpen(true)}>
            측정 방법과 한계
          </button>
          <p className="ab-credit">
            출처: {meta.source} · {meta.week}주({meta.weekStart}) 측정 · 카카오 로컬 {meta.kakaoFetchedAt} 조회
          </p>
        </footer>
      </aside>

      <main
        className="ab-stage"
        ref={stageRef}
        data-split={Math.round(split)}
        data-mode="live"
        data-sheet={sheetMode ?? 'closed'}
        aria-label={`현재 화면 ${activeKindLabel} 안개 지도`}
      >
        <MapStage
          initialCenter={initialCenter}
          initialLevel={initialLevel}
          ai={livePins.ai}
          fog={livePins.fog}
          selectedId={selected ? selected.id : null}
          onSelect={onSelect}
          onClear={onClear}
          split={split}
          splitRef={splitRef}
          kakaoKey={kakaoKey}
          onViewIdle={handleViewIdle}
          flyTo={flyTo}
          preview={
            showSnapshot && snapshot && snapshotKind ? (
              <SnapshotPreview snapshot={snapshot} kind={snapshotKind} />
            ) : (
              <div className="ab-preview ab-preview-quiet">
                <p className="ab-preview-fog-only">지도를 펼치는 중…</p>
              </div>
            )
          }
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

        {liveSlow && liveStatus === 'loading' && (
          <div className="ab-slow-banner" role="status" data-state="slow">
            {SLOW_RESPONSE_TEXT}
          </div>
        )}

        {liveNote && (
          <div className="ab-live-note" data-kind={liveNote.kind} role="status">
            {liveNote.text}
          </div>
        )}

        {showLiveError && (
          <div className="ab-state" role="alert" data-state="error">
            <p className="ab-state-title">{LIVE_ERROR_TITLE}</p>
            <p className="ab-state-body">{LIVE_ERROR_BODY}</p>
            <div className="ab-state-acts">
              <button type="button" className="ab-state-btn ab-state-btn-primary" onClick={retryLive}>
                {RETRY_LABEL}
              </button>
              <button type="button" className="ab-state-btn" onClick={goSeongsu}>
                {BACK_TO_SEONGSU_LABEL}
              </button>
            </div>
          </div>
        )}

        {liveEmpty && !showLiveError && (
          <div className="ab-state" role="status" data-state="empty">
            <p className="ab-state-title">이 화면엔 {activeKindLabel}가 0곳이에요</p>
            <p className="ab-state-body">
              현재 화면 안에 카카오맵에 등록된 {activeKindLabel}가 없습니다. 지도를 더 넓게 줄이거나 다른 동네로 이동해
              보세요.
            </p>
            <div className="ab-state-acts">
              <button type="button" className="ab-state-btn ab-state-btn-primary" onClick={goSeongsu}>
                {BACK_TO_SEONGSU_LABEL}
              </button>
              <button type="button" className="ab-state-btn" onClick={zoomOut}>
                {ZOOM_OUT_LABEL}
              </button>
              {queryText.trim() !== '' && (
                <button type="button" className="ab-state-btn" onClick={clearQuery}>
                  {CLEAR_QUERY_LABEL}
                </button>
              )}
            </div>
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

        {sheetMode === null && (
          <button type="button" className="ab-list-open" onClick={() => setListOpen(true)}>
            {listData ? `대표 목록 · AI가 본 곳 ${listData.aiCount}곳` : '실측 목록 보기'}
          </button>
        )}

        {toast && (
          <div className="ab-toast" role="status">
            {toast}
          </div>
        )}

        <section
          className="ab-sheet"
          data-open={sheetMode ? 'true' : 'false'}
          data-mode={sheetMode ?? 'closed'}
          aria-live="polite"
          aria-hidden={sheetMode === null}
        >
          {sheetMode === 'store' && selected && selectedRow && (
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
                  <div className="ab-sheet-links">
                    <Link className="ab-sheet-link" href={placePath(selected.id)}>
                      상세 페이지 <span aria-hidden="true">↗</span>
                    </Link>
                    <a className="ab-sheet-link" href={kakaoPlaceUrl(selected.id)} target="_blank" rel="noopener noreferrer">
                      카카오맵에서 보기 <span aria-hidden="true">↗</span>
                    </a>
                  </div>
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
                    <Link className="ab-sheet-link ab-sheet-link-quiet" href={placePath(selected.id)}>
                      상세 페이지 <span aria-hidden="true">↗</span>
                    </Link>
                  </div>
                </>
              )}

              <div className="ab-sheet-acts">
                <button
                  type="button"
                  className="ab-act"
                  aria-pressed={savedSelected}
                  onClick={() => handleToggleSaved(selectedRow)}
                >
                  {savedSelected ? '저장됨' : '저장'}
                </button>
                <button
                  type="button"
                  className="ab-act"
                  aria-pressed={visitedSelected}
                  onClick={() => handleToggleVisited(selectedRow)}
                >
                  {visitedSelected ? '가봤어요 ✓' : '가봤어요'}
                </button>
                <button type="button" className="ab-act" onClick={() => shareFor(selectedRow.id)}>
                  공유 링크 복사
                </button>
              </div>
              {savedSelected && (
                <p className="ab-sheet-status">{keepStatusLine(rowToKept(selectedRow))}</p>
              )}
            </div>
          )}

          {sheetMode === 'list' && (
            <div className="ab-sheet-inner ab-list-inner">
              <div className="ab-list-head">
                <div className="ab-list-headtext">
                  <p className="ab-list-eyebrow">
                    {listData ? listData.eyebrow : `현재 화면 · ${activeKindLabel} · ${meta.week}주`}
                  </p>
                  <h2 className="ab-list-title">
                    {listData ? listData.title : '지도를 조금 더 확대하면 이 화면의 가게를 목록으로 보여 드립니다'}
                  </h2>
                </div>
                <button type="button" className="ab-list-collapse" onClick={() => setListOpen(false)}>
                  접기
                </button>
              </div>

              {listData && liveEmpty ? (
                <p className="ab-list-empty">
                  현재 화면 안에 카카오맵에 등록된 {activeKindLabel}가 없습니다. 지도 위 안내의 「{ZOOM_OUT_LABEL}」·
                  「{BACK_TO_SEONGSU_LABEL}」·「{CLEAR_QUERY_LABEL}」 버튼으로 이동해 보세요.
                </p>
              ) : listData ? (
                <>
                  <div className="ab-list-cols">
                    <div className="ab-list-col">
                      <h3 className="ab-list-h">
                        AI가 본 곳 <b>{listData.aiCount}곳</b>
                        <span> 개별 GenRank 원문</span>
                      </h3>
                      {listData.ai.length > 0 ? (
                        <ul className="ab-rows ab-rows-ai">
                          {listData.ai.map((s) => (
                            <StoreRow key={`ai-${s.id}`} {...rowProps(s)} />
                          ))}
                        </ul>
                      ) : (
                        <p className="ab-list-empty">이 화면엔 AI가 이름을 부른 가게가 없습니다.</p>
                      )}
                    </div>
                    <div className="ab-list-col">
                      <h3 className="ab-list-h">
                        안개 너머 <b>{listData.invisible}곳</b>
                        <span> AI가 한 번도 부르지 않은 가게</span>
                      </h3>
                      {listData.fog.length > 0 ? (
                        <ul className="ab-rows ab-rows-fog">
                          {listData.fog.map((s) => (
                            <StoreRow key={`fog-${s.id}`} {...rowProps(s)} />
                          ))}
                        </ul>
                      ) : (
                        <p className="ab-list-empty">
                          {liveReady ? '이 화면엔 안개 너머 가게가 없습니다.' : '이 화면의 안개 너머 가게를 세는 중입니다.'}
                        </p>
                      )}
                    </div>
                  </div>
                  {listData.regionUrl && (
                    <a
                      className="ab-ul ab-ul-strong ab-list-regionlink"
                      href={listData.regionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GenRank 지역 질문 원문 열기 <span aria-hidden="true">↗</span>
                    </a>
                  )}
                  <p className="ab-list-when">
                    <b>이럴 때</b> {TARGET_MOMENT}.
                  </p>
                  <p className="ab-list-foot">
                    {OPENING_COPY}
                    {snapshot ? ` 대표 4개 동네 실측(${snapshot.week}주) · ${snapshotAreaSummary(snapshot)}.` : ''}
                  </p>
                </>
              ) : (
                <p className="ab-list-empty">
                  지도를 조금 더 확대하거나 역·동네·주소를 검색하면 그 화면의 AI 언급 가게와 안개 너머 가게를 여기에
                  나열합니다.
                </p>
              )}
            </div>
          )}
        </section>
      </main>

      {methodOpen && (
        <MethodSheet
          meta={meta}
          kind={activeKind}
          region={live && !live.tooWide ? live.region : null}
          table={table}
          nation={nation}
          onClose={() => setMethodOpen(false)}
        />
      )}

      {keepOpen && (
        <KeepSheet
          state={keep}
          week={meta.week}
          nModels={meta.nModels}
          onClose={() => setKeepOpen(false)}
          onToggleSaved={handleToggleSaved}
          onToggleVisited={handleToggleVisited}
          onShowOnMap={handleShowOnMap}
          onShare={(s) => shareFor(s.id)}
        />
      )}
    </div>
  );
}

export function kindLabel(kind: Kind): string {
  return kind === 'cafe' ? '카페' : '음식점';
}
