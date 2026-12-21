'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChipsState, CourseResponse, HealthResponse, Region, Spot } from '@/lib/types';
import { ApiRequestError, fetchCourse, fetchHealth, fetchRegions } from '@/lib/client/api';
import { parseChipParam, type SectorKey } from '@/lib/course/sectors';
import type { MapPin } from '@/lib/map';
import MapCanvas from './MapCanvas';
import CoursePanel, { type PanelStatus } from './CoursePanel';
import FilterChips from './FilterChips';
import RegionPicker from './RegionPicker';
import SummaryTabs from './SummaryTabs';
import CourseList from './CourseList';
import Sheet from './Sheet';
import PlaceDrawer from './PlaceDrawer';
import { EmptyState, ErrorState, SetupNotice, Skeleton } from './States';
import { IconRefresh, IconWarn } from './Icons';

const EMPTY_CHIPS: ChipsState = { situation: [], food: [], hobby: [], mood: [] };
const REGION_KEY = 'dongnae-course:region';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type InitialState = { region: string; chips: ChipsState; seed: number };

function readUrlState(): InitialState {
  if (typeof window === 'undefined') return { region: 'seoul-gangdong', chips: EMPTY_CHIPS, seed: 0 };
  const params = new URLSearchParams(window.location.search);
  let region = params.get('region') ?? '';
  if (!SLUG_RE.test(region)) {
    try {
      region = window.localStorage.getItem(REGION_KEY) ?? '';
    } catch {
      region = '';
    }
  }
  if (!SLUG_RE.test(region)) region = 'seoul-gangdong';
  const seedRaw = params.get('seed') ?? '0';
  return {
    region,
    chips: {
      situation: parseChipParam(params.get('situation') ?? undefined, 'situation'),
      food: parseChipParam(params.get('food') ?? undefined, 'food'),
      hobby: parseChipParam(params.get('hobby') ?? undefined, 'hobby'),
      mood: parseChipParam(params.get('mood') ?? undefined, 'mood'),
    },
    seed: /^\d{1,3}$/.test(seedRaw) ? Number(seedRaw) : 0,
  };
}

export default function AppShell() {
  const [hydrated, setHydrated] = useState(false);
  const [region, setRegion] = useState('seoul-gangdong');
  const [chips, setChips] = useState<ChipsState>(EMPTY_CHIPS);
  const [seed, setSeed] = useState(0);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [regionsError, setRegionsError] = useState<string | null>(null);

  const [course, setCourse] = useState<CourseResponse | null>(null);
  const [status, setStatus] = useState<PanelStatus>('loading');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [error, setError] = useState<ApiRequestError | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const [tab, setTab] = useState<'course' | 'warn'>('course');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const requestId = useRef(0);

  // 1) Restore state from URL / localStorage after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    const initial = readUrlState();
    setRegion(initial.region);
    setChips(initial.chips);
    setSeed(initial.seed);
    setHydrated(true);
  }, []);

  // 2) Health + 84-region catalog once.
  useEffect(() => {
    let alive = true;
    fetchHealth()
      .then((value) => {
        if (alive) setHealth(value);
      })
      .catch(() => {
        if (alive) setHealth(null);
      });
    fetchRegions()
      .then((value) => {
        if (alive) setRegions(value.regions);
      })
      .catch((reason: unknown) => {
        if (alive) setRegionsError(reason instanceof Error ? reason.message : '지역 목록을 불러오지 못했어요');
      });
    return () => {
      alive = false;
    };
  }, []);

  // 3) Course fetch whenever region / chips / seed change (previous request aborted).
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const id = ++requestId.current;
    let skeletonTimer: number | undefined;
    if (!course) {
      skeletonTimer = window.setTimeout(() => {
        if (requestId.current === id) setShowSkeleton(true);
      }, 300);
    }
    setBusy(true);
    setError(null);
    fetchCourse({ region, ...chips, seed }, controller.signal)
      .then((data) => {
        if (id !== requestId.current) return;
        window.clearTimeout(skeletonTimer);
        setCourse(data);
        setBusy(false);
        setShowSkeleton(false);
        setStatus(data.stops.length ? 'ready' : 'empty');
        setSelectedId((prev) => (prev && (data.stops.some((s) => s.id === prev) || data.candidates.some((c) => c.id === prev)) ? prev : null));
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || id !== requestId.current) return;
        window.clearTimeout(skeletonTimer);
        setBusy(false);
        setShowSkeleton(false);
        setError(reason instanceof ApiRequestError ? reason : new ApiRequestError(0, 'UNKNOWN', '알 수 없는 오류가 발생했어요'));
        setStatus('error');
      });
    return () => {
      controller.abort();
      if (skeletonTimer) window.clearTimeout(skeletonTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `course` is read only for the skeleton delay
  }, [hydrated, region, chips, seed, retryTick]);

  // 4) Keep the URL shareable: ?region=..&situation=..&food=..&hobby=..&mood=..&seed=..
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    params.set('region', region);
    for (const sector of ['situation', 'food', 'hobby', 'mood'] as const) {
      if (chips[sector].length) params.set(sector, chips[sector].join(','));
    }
    if (seed > 0) params.set('seed', String(seed));
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    try {
      window.localStorage.setItem(REGION_KEY, region); // region slug only — never Kakao data
    } catch {
      /* storage unavailable */
    }
  }, [hydrated, region, chips, seed]);

  const toggleChip = useCallback((sector: SectorKey, chipId: string) => {
    setChips((prev) => {
      const picked = prev[sector];
      const next = picked.includes(chipId) ? picked.filter((id) => id !== chipId) : picked.length >= 2 ? picked : [...picked, chipId];
      if (next === picked) return prev;
      return { ...prev, [sector]: next };
    });
    setSeed(0);
  }, []);

  const changeRegion = useCallback((slug: string) => {
    setRegion(slug);
    setSeed(0);
    setSelectedId(null);
    setTab('course');
  }, []);

  const reshuffle = useCallback(() => {
    setSeed((value) => (value + 1) % 1000);
  }, []);

  const retry = useCallback(() => {
    setRetryTick((value) => value + 1);
  }, []);

  const clearChips = useCallback(() => {
    setChips(EMPTY_CHIPS);
    setSeed(0);
  }, []);

  const selectSpot = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const closeDrawer = useCallback(() => {
    setSelectedId(null);
  }, []);

  const stops = useMemo(() => course?.stops ?? [], [course]);
  const hype = useMemo(
    () => (course?.candidates.filter((spot) => spot.trust?.verdict === 'hype') ?? []).sort((a, b) => (a.trust?.trustScore ?? 100) - (b.trust?.trustScore ?? 100) || a.name.localeCompare(b.name)),
    [course],
  );

  const pins = useMemo<MapPin[]>(() => {
    const list: MapPin[] = [];
    stops.forEach((spot, index) => {
      if (spot.lat !== null && spot.lng !== null) {
        list.push({ id: spot.id, name: spot.name, category: spot.category, lat: spot.lat, lng: spot.lng, order: index + 1, hype: spot.trust?.verdict === 'hype' });
      }
    });
    const stopIds = new Set(stops.map((spot) => spot.id));
    let extra = 0;
    for (const spot of hype) {
      if (extra >= 5) break; // keep the map readable: only the 5 most suspicious candidates get an extra pin
      if (!stopIds.has(spot.id) && spot.lat !== null && spot.lng !== null) {
        list.push({ id: spot.id, name: spot.name, category: spot.category, lat: spot.lat, lng: spot.lng, order: null, hype: true });
        extra += 1;
      }
    }
    return list;
  }, [stops, hype]);

  const route = useMemo(
    () => stops.filter((spot) => spot.lat !== null && spot.lng !== null).map((spot) => ({ lat: spot.lat as number, lng: spot.lng as number })),
    [stops],
  );
  const legs = useMemo(() => {
    if (!course) return [];
    const byId = new Map(stops.map((spot) => [spot.id, spot]));
    return course.legs.flatMap((leg) => {
      const from = leg.fromId === 'anchor' ? course.anchor : byId.get(leg.fromId) ?? null;
      const to = byId.get(leg.toId);
      if (!from || !to || from.lat == null || from.lng == null || to.lat === null || to.lng === null) return [];
      return [{ lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2, minutes: leg.minutes }];
    });
  }, [course, stops]);

  const selectedSpot: Spot | null = useMemo(() => {
    if (!selectedId || !course) return null;
    return course.stops.find((spot) => spot.id === selectedId) ?? course.candidates.find((spot) => spot.id === selectedId) ?? null;
  }, [selectedId, course]);

  const keyMissing = health != null && (!health.genrank || !health.kakaoLocal);
  const panelBusy = busy && status !== 'loading';
  const listBody =
    status === 'error' ? (
      error?.code === 'NOT_CONFIGURED' && health ? <SetupNotice health={health} compact /> : <ErrorState error={error} onRetry={retry} />
    ) : status === 'empty' ? (
      <EmptyState onClearChips={clearChips} />
    ) : status === 'loading' && showSkeleton ? (
      <Skeleton />
    ) : course ? (
      <CourseList course={course} tab={tab} hype={hype} selectedId={selectedId} onSelect={selectSpot} />
    ) : status === 'loading' ? (
      <Skeleton />
    ) : null;

  return (
    <div className="app">
      <MapCanvas pins={pins} route={route} legs={legs} anchor={course?.anchor ?? null} selectedId={selectedId} onSelect={selectSpot} />

      <CoursePanel
        regions={regions}
        region={region}
        onRegion={changeRegion}
        chips={chips}
        onToggleChip={toggleChip}
        onReshuffle={reshuffle}
        busy={panelBusy}
        health={health}
        course={course}
        status={status}
        showSkeleton={showSkeleton}
        error={error}
        onRetry={retry}
        tab={tab}
        onTab={setTab}
        hype={hype}
        selectedId={selectedId}
        onSelectSpot={selectSpot}
        onClearChips={clearChips}
      />

      <div className="m-top">
        <div className="m-search-row">
          <RegionPicker regions={regions} value={region} onChange={changeRegion} variant="mobile" />
          <button type="button" className={`btn-primary${panelBusy ? ' spin' : ''}`} onClick={reshuffle} disabled={panelBusy} aria-label="코스 다시 짜기">
            <IconRefresh size={14} />
            다시 짜기
          </button>
        </div>
        <FilterChips chips={chips} onToggle={toggleChip} variant="mobile" />
      </div>

      <Sheet
        head={
          <>
            <SummaryTabs course={course} tab={tab} hypeCount={hype.length} onTab={setTab} labels={{ course: '코스', warn: '허수 주의' }} />
          </>
        }
      >
        <div className="list" role="tabpanel" aria-label={tab === 'course' ? '추천 코스 목록' : '허수 주의 후보 목록'}>
          {keyMissing && health && !course ? <SetupNotice health={health} compact /> : null}
          {regionsError ? (
            <div className="state-card error" role="alert"><p>{regionsError}</p></div>
          ) : null}
          {course?.warnings?.length ? (
            <div className="warnings" role="status">
              {course.warnings.map((warning, index) => (
                <span className="warn-line" key={`${warning.code}-${index}`}>
                  <IconWarn size={12} />
                  <span>{warning.message}</span>
                </span>
              ))}
            </div>
          ) : null}
          {listBody}
        </div>
      </Sheet>

      <PlaceDrawer spot={selectedSpot} onClose={closeDrawer} />
    </div>
  );
}
