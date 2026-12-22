'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChipsState, CourseResponse, HealthResponse, Region, Spot } from '@/lib/types';
import { ApiRequestError, fetchCourse, fetchHealth, fetchRegions } from '@/lib/client/api';
import { getPurpose, parseChipParam, SECTORS, type SectorKey } from '@/lib/course/sectors';
import { subareasOf } from '@/lib/course/regions';
import { resolveTier } from '@/lib/course/scoring';
import { allSpotsOf, buildCourseView, limitedSpots, type CourseTab } from '@/lib/course/view';
import { shortCategory } from '@/lib/placeText';
import { SITE_TAGLINE } from '@/lib/site';
import type { MapPin } from '@/lib/map';
import MapCanvas from './MapCanvas';
import CoursePanel, { type PanelStatus } from './CoursePanel';
import RegionPicker from './RegionPicker';
import SubareaChips from './SubareaChips';
import SummaryTabs from './SummaryTabs';
import CourseList from './CourseList';
import Sheet from './Sheet';
import PurposeBar from './PurposeBar';
import FilterSheet from './FilterSheet';
import AttributionFoot from './AttributionFoot';
import PlaceDrawer from './PlaceDrawer';
import { EmptyState, ErrorState, SetupNotice, Skeleton } from './States';
import { IconRefresh, IconSliders, IconWarn, IconX } from './Icons';

const EMPTY_CHIPS: ChipsState = { situation: [], food: [], hobby: [], mood: [] };
const REGION_KEY = 'dongnae-course:region';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CHIP_KEYS = ['situation', 'food', 'hobby', 'mood'] as const;

type InitialState = { region: string; subarea: string | null; purpose: string | null; chips: ChipsState; seed: number };

type Props = {
  /** Effective region slug resolved on the server (used when no SSR course is present). */
  initialRegion?: string | null;
  /** Region catalog loaded on the server. null = unknown/failed → retry in the browser; [] = not configured. */
  initialRegions?: Region[] | null;
  /** Server-rendered course for the current URL. When present, the first HTML already contains the course. */
  initialCourse?: CourseResponse | null;
  /** Server-side health booleans (never key values). */
  initialHealth?: HealthResponse | null;
};

function requestKeyOf(region: string, subarea: string | null, purpose: string | null, chips: ChipsState, seed: number, retryTick: number): string {
  return JSON.stringify([region, subarea, purpose, chips.situation, chips.food, chips.hobby, chips.mood, seed, retryTick]);
}

function readSubareaParam(params: URLSearchParams): string | null {
  const raw = (params.get('subarea') ?? '').trim();
  return raw ? raw.slice(0, 20) : null;
}

function readUrlState(): InitialState {
  if (typeof window === 'undefined') return { region: 'seoul-gangdong', subarea: null, purpose: null, chips: EMPTY_CHIPS, seed: 0 };
  const params = new URLSearchParams(window.location.search);
  let region = params.get('region') ?? '';
  if (!SLUG_RE.test(region)) {
    // Dedicated region URLs: /r/{slug}
    const pathMatch = /^\/r\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(window.location.pathname);
    region = pathMatch ? pathMatch[1] : '';
  }
  if (!SLUG_RE.test(region)) {
    try {
      region = window.localStorage.getItem(REGION_KEY) ?? '';
    } catch {
      region = '';
    }
  }
  if (!SLUG_RE.test(region)) region = 'seoul-gangdong';
  const seedRaw = params.get('seed') ?? '0';
  const purposeRaw = (params.get('purpose') ?? '').trim();
  return {
    region,
    subarea: readSubareaParam(params),
    purpose: getPurpose(purposeRaw) ? purposeRaw : null,
    chips: {
      situation: parseChipParam(params.get('situation') ?? undefined, 'situation'),
      food: parseChipParam(params.get('food') ?? undefined, 'food'),
      hobby: parseChipParam(params.get('hobby') ?? undefined, 'hobby'),
      mood: parseChipParam(params.get('mood') ?? undefined, 'mood'),
    },
    seed: /^\d{1,3}$/.test(seedRaw) ? Number(seedRaw) : 0,
  };
}

export default function AppShell({
  initialRegion = null,
  initialRegions = null,
  initialCourse = null,
  initialHealth = null,
}: Props = {}) {
  const startRegion = initialCourse?.region.slug ?? (initialRegion && SLUG_RE.test(initialRegion) ? initialRegion : 'seoul-gangdong');
  const startSubarea = initialCourse?.subarea ?? null;
  const startPurpose = initialCourse?.purpose ?? null;
  const startChips = initialCourse?.chips ?? EMPTY_CHIPS;
  const startSeed = initialCourse?.seed ?? 0;
  const notConfigured = Boolean(initialHealth && !initialHealth.genrank && !initialCourse);

  const [hydrated, setHydrated] = useState(false);
  const [region, setRegion] = useState(startRegion);
  const [subarea, setSubarea] = useState<string | null>(startSubarea);
  const [purpose, setPurpose] = useState<string | null>(startPurpose);
  const [chips, setChips] = useState<ChipsState>(startChips);
  const [seed, setSeed] = useState(startSeed);

  const [health, setHealth] = useState<HealthResponse | null>(initialHealth);
  const [regions, setRegions] = useState<Region[]>(initialRegions ?? []);
  const [regionsError, setRegionsError] = useState<string | null>(null);

  const [course, setCourse] = useState<CourseResponse | null>(initialCourse);
  const [status, setStatus] = useState<PanelStatus>(
    initialCourse ? (initialCourse.stops.length ? 'ready' : 'empty') : notConfigured ? 'error' : 'loading',
  );
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [error, setError] = useState<ApiRequestError | null>(
    notConfigured ? new ApiRequestError(503, 'NOT_CONFIGURED', '서버 환경변수 GENRANK_API_KEY가 구성되지 않았습니다') : null,
  );
  const [busy, setBusy] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const [tab, setTab] = useState<CourseTab>('plans');
  const [planIndex, setPlanIndex] = useState(0);
  const [customIds, setCustomIds] = useState<string[]>([]);
  const [consensusOnly, setConsensusOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftChips, setDraftChips] = useState<ChipsState>(EMPTY_CHIPS);
  const requestId = useRef(0);
  // Request key already rendered (by SSR or a previous fetch) — avoids a duplicate client fetch after hydration.
  const lastLoadedKey = useRef<string | null>(
    initialCourse || notConfigured ? requestKeyOf(startRegion, startSubarea, startPurpose, startChips, startSeed, 0) : null,
  );

  // 1) Restore state from URL / localStorage after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    const initial = readUrlState();
    setRegion(initial.region);
    setSubarea(initial.subarea);
    setPurpose(initial.purpose);
    setChips(initial.chips);
    setSeed(initial.seed);
    setHydrated(true);
  }, []);

  // 2) Health + 84-region catalog — only when the server could not provide them.
  useEffect(() => {
    let alive = true;
    if (!initialHealth) {
      fetchHealth()
        .then((value) => {
          if (alive) setHealth(value);
        })
        .catch(() => {
          if (alive) setHealth(null);
        });
    }
    if (initialRegions === null) {
      fetchRegions()
        .then((value) => {
          if (alive) setRegions(value.regions);
        })
        .catch((reason: unknown) => {
          if (alive) setRegionsError(reason instanceof Error ? reason.message : '지역 목록을 불러오지 못했어요');
        });
    }
    return () => {
      alive = false;
    };
  }, [initialHealth, initialRegions]);

  // 3) Course fetch whenever region / subarea / chips / seed change (previous request aborted).
  //    Skipped for the state that was already rendered on the server (initialCourse).
  useEffect(() => {
    if (!hydrated) return;
    const key = requestKeyOf(region, subarea, purpose, chips, seed, retryTick);
    if (lastLoadedKey.current === key) {
      if (course) {
        setError(null);
        setStatus(course.stops.length ? 'ready' : 'empty');
      }
      return;
    }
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
    fetchCourse({ region, subarea, purpose, ...chips, seed }, controller.signal)
      .then((data) => {
        if (id !== requestId.current) return;
        window.clearTimeout(skeletonTimer);
        lastLoadedKey.current = key;
        setCourse(data);
        setSubarea(data.subarea ?? null);
        setPurpose(data.purpose ?? null);
        setPlanIndex((prev) => Math.min(prev, Math.max(0, (data.plans?.length ?? 1) - 1)));
        setCustomIds((prev) => prev.filter((spotId) => data.candidates.some((candidate) => candidate.id === spotId)));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- region/subarea/purpose/chips/seed are captured by requestKeyOf()
  }, [hydrated, region, subarea, purpose, chips, seed, retryTick]);

  // 4) Keep the URL shareable: ?region=..&subarea=..&situation=..&food=..&hobby=..&mood=..&seed=..
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    params.set('region', region);
    if (subarea) params.set('subarea', subarea);
    if (purpose) params.set('purpose', purpose);
    for (const sector of CHIP_KEYS) {
      if (chips[sector].length) params.set(sector, chips[sector].join(','));
    }
    if (seed > 0) params.set('seed', String(seed));
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    try {
      window.localStorage.setItem(REGION_KEY, region); // region slug only — never Kakao data
    } catch {
      /* storage unavailable */
    }
  }, [hydrated, region, subarea, purpose, chips, seed]);

  const toggleChip = useCallback((sector: SectorKey, chipId: string) => {
    setChips((prev) => {
      const picked = prev[sector];
      const next = picked.includes(chipId) ? picked.filter((id) => id !== chipId) : picked.length >= 2 ? picked : [...picked, chipId];
      if (next === picked) return prev;
      return { ...prev, [sector]: next };
    });
    setSeed(0);
    setPlanIndex(0);
  }, []);

  const changeRegion = useCallback((slug: string) => {
    setRegion(slug);
    setSubarea(null);
    setSeed(0);
    setSelectedId(null);
    setTab('plans');
    setPlanIndex(0);
    setCustomIds([]);
    setConsensusOnly(false);
    setFilterOpen(false);
  }, []);

  const changeSubarea = useCallback((value: string | null) => {
    setSubarea(value);
    setSeed(0);
    setSelectedId(null);
    setPlanIndex(0);
    setCustomIds([]);
  }, []);

  const changePurpose = useCallback((value: string | null) => {
    setPurpose(value);
    setSeed(0);
    setPlanIndex(0);
    setCustomIds([]);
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
    setPlanIndex(0);
  }, []);

  const selectSpot = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const closeDrawer = useCallback(() => {
    setSelectedId(null);
  }, []);

  const openFilter = useCallback(() => {
    setDraftChips(chips);
    setFilterOpen(true);
  }, [chips]);

  const closeFilter = useCallback(() => {
    setFilterOpen(false);
  }, []);

  const toggleDraftChip = useCallback((sector: SectorKey, chipId: string) => {
    setDraftChips((prev) => {
      const picked = prev[sector];
      const next = picked.includes(chipId) ? picked.filter((id) => id !== chipId) : picked.length >= 2 ? picked : [...picked, chipId];
      if (next === picked) return prev;
      return { ...prev, [sector]: next };
    });
  }, []);

  const clearDraft = useCallback(() => {
    setDraftChips(EMPTY_CHIPS);
  }, []);

  const applyDraft = useCallback(() => {
    setChips(draftChips);
    setSeed(0);
    setPlanIndex(0);
    setFilterOpen(false);
  }, [draftChips]);

  const toggleCustom = useCallback((id: string) => {
    setCustomIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }, []);

  const clearCustom = useCallback(() => {
    setCustomIds([]);
  }, []);

  const limited = useMemo(() => limitedSpots(course), [course]);
  const effectiveTab: CourseTab = tab === 'limited' && limited.length === 0 ? 'plans' : tab;
  const view = useMemo(
    () => buildCourseView(course, { tab: effectiveTab, planIndex, customIds, consensusOnly }),
    [course, effectiveTab, planIndex, customIds, consensusOnly],
  );
  const stops = useMemo(() => view?.stops ?? [], [view]);

  const subareas = useMemo(() => {
    const selected = regions.find((item) => item.slug === region);
    return selected ? subareasOf(selected) : [];
  }, [regions, region]);

  // Map shows the displayed course stops (numbered dots); speech bubbles appear only for a selected pin.
  const pins = useMemo<MapPin[]>(
    () =>
      stops.flatMap((spot, index) =>
        spot.lat !== null && spot.lng !== null
          ? [{ id: spot.id, name: spot.name, category: shortCategory(spot.category, '장소'), lat: spot.lat, lng: spot.lng, order: index + 1, hype: resolveTier(spot.trust) === 'limited' }]
          : [],
      ),
    [stops],
  );

  const spotById = useMemo(() => new Map<string, Spot>(stops.map((spot) => [spot.id, spot])), [stops]);

  // A selected candidate outside the course is shown with a temporary pin + bubble (excluded from fitBounds).
  const focusPin = useMemo<MapPin | null>(() => {
    if (!selectedId || !course) return null;
    if (stops.some((spot) => spot.id === selectedId)) return null;
    const spot = allSpotsOf(course).get(selectedId);
    if (!spot || spot.lat === null || spot.lng === null) return null;
    return { id: spot.id, name: spot.name, category: shortCategory(spot.category, '장소'), lat: spot.lat, lng: spot.lng, order: null, hype: resolveTier(spot.trust) === 'limited' };
  }, [selectedId, course, stops]);

  const route = useMemo(
    () => stops.filter((spot) => spot.lat !== null && spot.lng !== null).map((spot) => ({ lat: spot.lat as number, lng: spot.lng as number })),
    [stops],
  );
  const legs = useMemo(() => {
    if (!course || !view) return [];
    return view.legs.flatMap((leg) => {
      const from = leg.fromId === 'anchor' ? course.anchor : spotById.get(leg.fromId) ?? null;
      const to = spotById.get(leg.toId);
      if (!from || !to || from.lat == null || from.lng == null || to.lat === null || to.lng === null) return [];
      return [{ lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2, minutes: leg.minutes }];
    });
  }, [course, view, spotById]);

  const selectedSpot: Spot | null = useMemo(() => {
    if (!selectedId || !course) return null;
    return allSpotsOf(course).get(selectedId) ?? null;
  }, [selectedId, course]);

  const pickedChips = useMemo(() => {
    const list: { sector: SectorKey; id: string; label: string }[] = [];
    for (const sector of SECTORS) {
      for (const chip of sector.chips) {
        if (chips[sector.key].includes(chip.id)) list.push({ sector: sector.key, id: chip.id, label: chip.label });
      }
    }
    return list;
  }, [chips]);

  const summary = view ? { stops: view.stops.length, minutes: view.totalMinutes } : null;
  const keyMissing = health != null && (!health.genrank || !health.kakaoLocal);
  const panelBusy = busy && status !== 'loading';
  const activeRegionSlug = course?.region.slug ?? region;
  const activeLeaf = course?.aiLeaves?.[0]?.leaf ?? null;
  const listBody =
    status === 'error' ? (
      error?.code === 'NOT_CONFIGURED' && health ? <SetupNotice health={health} compact /> : <ErrorState error={error} onRetry={retry} />
    ) : status === 'empty' ? (
      <EmptyState onClearChips={clearChips} />
    ) : status === 'loading' && showSkeleton ? (
      <Skeleton />
    ) : course && view ? (
      <CourseList
        course={course}
        view={view}
        selectedId={selectedId}
        onSelect={selectSpot}
        onPlanIndex={setPlanIndex}
        onToggleCustom={toggleCustom}
        onClearCustom={clearCustom}
        onConsensus={setConsensusOnly}
      />
    ) : status === 'loading' ? (
      <Skeleton />
    ) : null;

  return (
    <div className="app">
      <MapCanvas pins={pins} route={route} legs={legs} anchor={course?.anchor ?? null} selectedId={selectedId} focusPin={focusPin} onSelect={selectSpot} />

      <CoursePanel
        regions={regions}
        region={region}
        onRegion={changeRegion}
        subareas={subareas}
        subarea={subarea}
        onSubarea={changeSubarea}
        chips={chips}
        onToggleChip={toggleChip}
        purpose={purpose}
        onPurpose={changePurpose}
        onReshuffle={reshuffle}
        busy={panelBusy}
        health={health}
        course={course}
        view={view}
        status={status}
        showSkeleton={showSkeleton}
        error={error}
        onRetry={retry}
        tab={effectiveTab}
        onTab={setTab}
        limited={limited}
        selectedId={selectedId}
        onSelectSpot={selectSpot}
        onClearChips={clearChips}
        onPlanIndex={setPlanIndex}
        onToggleCustom={toggleCustom}
        onClearCustom={clearCustom}
        onConsensus={setConsensusOnly}
      />

      <div className="m-top">
        <div className="m-bar">
          <RegionPicker regions={regions} value={region} onChange={changeRegion} variant="mobile" />
          <button
            type="button"
            className={`m-filter-btn${pickedChips.length ? ' on' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={filterOpen}
            aria-label={pickedChips.length ? `취향 필터 (${pickedChips.length}개 선택)` : '취향 필터'}
            onClick={openFilter}
          >
            <IconSliders size={17} />
            <span>취향</span>
            {pickedChips.length ? <i className="m-filter-count">{pickedChips.length}</i> : null}
          </button>
          <button type="button" className={`m-reshuffle${panelBusy ? ' spin' : ''}`} onClick={reshuffle} disabled={panelBusy} aria-label="코스 다시 짜기">
            <IconRefresh size={18} />
          </button>
        </div>
        <SubareaChips options={subareas} value={subarea} onChange={changeSubarea} variant="mobile" />
        <PurposeBar value={purpose} onChange={changePurpose} variant="mobile" />
        {pickedChips.length ? (
          <div className="m-selchips" aria-label="선택한 취향">
            {pickedChips.map((chip) => (
              <button
                key={`${chip.sector}-${chip.id}`}
                type="button"
                className="selchip"
                onClick={() => toggleChip(chip.sector, chip.id)}
                aria-label={`${chip.label} 선택 해제`}
              >
                <i aria-hidden="true" />
                {chip.label}
                <IconX size={12} />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <Sheet
        head={<SummaryTabs course={course} summary={summary} tab={effectiveTab} limitedCount={limited.length} onTab={setTab} />}
        foot={
          <AttributionFoot
            updatedAt={course?.updatedAt ?? null}
            weekStart={course?.weekStart ?? null}
            regionSlug={activeRegionSlug}
            leaf={activeLeaf}
          />
        }
      >
        <div className="list" role="tabpanel" aria-label={effectiveTab === 'limited' ? '근거 부족 후보 목록' : effectiveTab === 'builder' ? '직접 담기 후보 목록' : '추천 코스 목록'}>
          <p className="svc-line">{SITE_TAGLINE}</p>
          {course?.subarea ? (
            <p className="subnote">
              <b>AI 지수는 {course.region.name} 기준 · 동선은 {course.subarea} 중심</b>
            </p>
          ) : null}
          {course?.localNote ? <p className="subnote local-note">{course.localNote}</p> : null}
          {keyMissing && health && !course && status !== 'error' ? <SetupNotice health={health} compact /> : null}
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

      {filterOpen ? (
        <FilterSheet
          draft={draftChips}
          onToggle={toggleDraftChip}
          onClear={clearDraft}
          onApply={applyDraft}
          onClose={closeFilter}
        />
      ) : null}

      <PlaceDrawer spot={selectedSpot} onClose={closeDrawer} regionSlug={activeRegionSlug} />
    </div>
  );
}
