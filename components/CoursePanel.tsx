'use client';

import { useCallback, useState } from 'react';
import type { ChipsState, CourseResponse, HealthResponse, Region, Spot } from '@/lib/types';
import type { ApiRequestError } from '@/lib/client/api';
import type { CourseTab, CourseView } from '@/lib/course/view';
import { SECTORS, type SectorKey } from '@/lib/course/sectors';
import { SITE_TAGLINE } from '@/lib/site';
import FilterSheet from './FilterSheet';
import RegionPicker from './RegionPicker';
import SubareaChips from './SubareaChips';
import CourseList from './CourseList';
import SummaryTabs from './SummaryTabs';
import AttributionFoot from './AttributionFoot';
import { EmptyState, ErrorState, SetupNotice, Skeleton } from './States';
import { IconClock, IconPinMark, IconRefresh, IconSliders, IconWarn } from './Icons';

export type PanelStatus = 'loading' | 'ready' | 'error' | 'empty';

const EMPTY_CHIPS: ChipsState = { situation: [], food: [], hobby: [], mood: [] };

type Props = {
  regions: Region[];
  region: string;
  onRegion: (slug: string) => void;
  subareas: string[];
  subarea: string | null;
  onSubarea: (value: string | null) => void;
  chips: ChipsState;
  onToggleChip: (sector: SectorKey, chipId: string) => void;
  purpose: string | null;
  onPurpose: (id: string | null) => void;
  consensusOnly?: boolean;
  onReshuffle: () => void;
  busy: boolean;
  health: HealthResponse | null;
  course: CourseResponse | null;
  view: CourseView | null;
  status: PanelStatus;
  showSkeleton: boolean;
  error: ApiRequestError | null;
  onRetry: () => void;
  tab: CourseTab;
  onTab: (tab: CourseTab) => void;
  limited: Spot[];
  selectedId: string | null;
  onSelectSpot: (id: string) => void;
  onClearChips: () => void;
  onPlanIndex: (index: number) => void;
  onToggleCustom: (id: string) => void;
  onClearCustom: () => void;
  onConsensus: (value: boolean) => void;
};

function pickedChipCount(chips: ChipsState): number {
  return chips.situation.length + chips.food.length + chips.hobby.length + chips.mood.length;
}

export default function CoursePanel(props: Props) {
  const {
    regions, region, onRegion, subareas, subarea, onSubarea, chips, onToggleChip, purpose, consensusOnly = false,
    onPurpose, onReshuffle, busy, health, course, view, status, showSkeleton, error, onRetry, tab, onTab, limited,
    selectedId, onSelectSpot, onClearChips, onPlanIndex, onToggleCustom, onClearCustom, onConsensus,
  } = props;

  const [filterOpen, setFilterOpen] = useState(false);
  const [draftChips, setDraftChips] = useState<ChipsState>(EMPTY_CHIPS);
  const [draftPurpose, setDraftPurpose] = useState<string | null>(null);
  const [draftConsensus, setDraftConsensus] = useState(false);

  const keyMissing = health != null && (!health.genrank || !health.kakaoLocal);
  const nearLimit = course?.quota?.nearLimit ?? health?.quota.nearLimit ?? false;
  const exhausted = course?.quota?.exhausted ?? health?.quota.exhausted ?? false;
  const activeCount = pickedChipCount(chips) + (purpose ? 1 : 0) + (consensusOnly ? 1 : 0);
  const summary = view ? { stops: view.stops.length, minutes: view.totalMinutes } : null;

  const openFilter = useCallback(() => {
    setDraftChips(chips);
    setDraftPurpose(purpose);
    setDraftConsensus(consensusOnly);
    setFilterOpen(true);
  }, [chips, purpose, consensusOnly]);

  const closeFilter = useCallback(() => setFilterOpen(false), []);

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
    setDraftPurpose(null);
    setDraftConsensus(false);
  }, []);

  const applyDraft = useCallback(() => {
    if (draftPurpose !== purpose) onPurpose(draftPurpose);
    if (draftConsensus !== consensusOnly) onConsensus(draftConsensus);
    for (const sector of SECTORS) {
      const previous = chips[sector.key];
      const next = draftChips[sector.key];
      for (const id of previous) if (!next.includes(id)) onToggleChip(sector.key, id);
      for (const id of next) if (!previous.includes(id)) onToggleChip(sector.key, id);
    }
    setFilterOpen(false);
  }, [chips, draftChips, draftPurpose, draftConsensus, purpose, consensusOnly, onPurpose, onConsensus, onToggleChip]);

  return (
    <aside className="panel" aria-label="코스 패널">
      <div className="panel-head">
        <div className="brand">
          <span className="logo"><IconPinMark size={24} /></span>
          <b>나간김에</b>
        </div>
      </div>
      <p className="svc-line">{SITE_TAGLINE}</p>

      <div className="search-row">
        <RegionPicker regions={regions} value={region} onChange={onRegion} />
        <button
          type="button"
          className={`filter-btn${activeCount ? ' on' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          aria-label={activeCount ? `필터 (${activeCount}개 적용)` : '필터'}
          onClick={openFilter}
        >
          <IconSliders size={16} />
          <span>필터</span>
          {activeCount ? <i className="filter-count">{activeCount}</i> : null}
        </button>
        <button type="button" className={`btn-primary${busy ? ' spin' : ''}`} onClick={onReshuffle} disabled={busy}>
          <IconRefresh size={15} />
          다시 짜기
        </button>
      </div>

      <SubareaChips options={subareas} value={subarea} onChange={onSubarea} />

      <div className="tabs-row">
        <SummaryTabs
          course={course}
          summary={summary}
          tab={tab === 'limited' && limited.length === 0 ? 'plans' : tab}
          limitedCount={limited.length}
          onTab={onTab}
        />
      </div>

      {course?.warnings?.length ? (
        <div className="warnings" role="status" aria-label="알림">
          {course.warnings.map((warning, index) => (
            <span className="warn-line" key={`${warning.code}-${index}`}>
              <IconWarn size={12} />
              <span>{warning.message}</span>
            </span>
          ))}
        </div>
      ) : null}
      {nearLimit || exhausted ? (
        <div className="warnings info" role="status">
          <span className="warn-line">
            <IconClock size={12} />
            <span>{exhausted ? '오늘 갱신 한도 소진 · 캐시된 결과를 보여드려요' : '오늘 갱신 한도에 가까워요 · 자동 새로고침을 멈췄어요'}</span>
          </span>
        </div>
      ) : null}

      <div className="list" role="tabpanel" aria-label={tab === 'limited' ? '근거 부족 후보 목록' : tab === 'builder' ? '직접 담기 후보 목록' : '추천 코스 목록'}>
        {keyMissing && health && !course && status !== 'error' ? <SetupNotice health={health} compact /> : null}

        {status === 'error' ? (
          error?.code === 'NOT_CONFIGURED' && health ? <SetupNotice health={health} /> : <ErrorState error={error} onRetry={onRetry} />
        ) : status === 'empty' ? (
          <EmptyState onClearChips={onClearChips} />
        ) : status === 'loading' && showSkeleton ? (
          <Skeleton />
        ) : course && view ? (
          <CourseList
            course={course}
            view={view}
            selectedId={selectedId}
            onSelect={onSelectSpot}
            onPlanIndex={onPlanIndex}
            onToggleCustom={onToggleCustom}
            onClearCustom={onClearCustom}
            onConsensus={onConsensus}
          />
        ) : status === 'loading' ? (
          <Skeleton />
        ) : null}
      </div>

      <AttributionFoot
        updatedAt={course?.updatedAt ?? null}
        weekStart={course?.weekStart ?? null}
        regionSlug={course?.region.slug ?? region}
        leaf={course?.aiLeaves?.[0]?.leaf ?? null}
        regionName={course?.region.name ?? null}
        subarea={course?.subarea ?? null}
        localNote={course?.localNote ?? null}
      />

      {filterOpen ? (
        <FilterSheet
          draft={draftChips}
          purpose={draftPurpose}
          consensusOnly={draftConsensus}
          onToggle={toggleDraftChip}
          onPurpose={setDraftPurpose}
          onConsensus={setDraftConsensus}
          onClear={clearDraft}
          onApply={applyDraft}
          onClose={closeFilter}
        />
      ) : null}
    </aside>
  );
}
