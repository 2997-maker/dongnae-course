'use client';

import { useState } from 'react';
import type { ChipsState, CourseResponse, HealthResponse, Region, Spot } from '@/lib/types';
import type { ApiRequestError } from '@/lib/client/api';
import type { CourseTab, CourseView } from '@/lib/course/view';
import { SECTORS, type SectorKey } from '@/lib/course/sectors';
import { SITE_TAGLINE } from '@/lib/site';
import FilterChips from './FilterChips';
import PurposeBar from './PurposeBar';
import RegionPicker from './RegionPicker';
import SubareaChips from './SubareaChips';
import CourseList from './CourseList';
import SummaryTabs from './SummaryTabs';
import AttributionFoot from './AttributionFoot';
import { EmptyState, ErrorState, SetupNotice, Skeleton } from './States';
import { IconChevron, IconClock, IconPinMark, IconRefresh, IconSliders, IconWarn } from './Icons';

export type PanelStatus = 'loading' | 'ready' | 'error' | 'empty';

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

function pickedChipLabels(chips: ChipsState): string[] {
  const labels: string[] = [];
  for (const sector of SECTORS) {
    for (const chip of sector.chips) {
      if (chips[sector.key].includes(chip.id)) labels.push(chip.label);
    }
  }
  return labels;
}

export default function CoursePanel(props: Props) {
  const {
    regions, region, onRegion, subareas, subarea, onSubarea, chips, onToggleChip, purpose, onPurpose, onReshuffle, busy, health,
    course, view, status, showSkeleton, error, onRetry, tab, onTab, limited, selectedId, onSelectSpot,
    onClearChips, onPlanIndex, onToggleCustom, onClearCustom, onConsensus,
  } = props;
  const [filterOpen, setFilterOpen] = useState(false);

  const keyMissing = health != null && (!health.genrank || !health.kakaoLocal);
  const nearLimit = course?.quota?.nearLimit ?? health?.quota.nearLimit ?? false;
  const exhausted = course?.quota?.exhausted ?? health?.quota.exhausted ?? false;
  const picked = pickedChipLabels(chips);
  const summary = view ? { stops: view.stops.length, minutes: view.totalMinutes } : null;

  return (
    <aside className="panel" aria-label="코스 패널">
      <div className="panel-head">
        <div className="brand">
          <span className="logo"><IconPinMark size={25} /></span>
          <b>나간김에</b>
        </div>
        <span className="brand-sub">15분 도보 동네 코스</span>
      </div>
      <p className="svc-line">{SITE_TAGLINE}</p>

      <div className="search-wrap">
        <div className="search-row">
          <RegionPicker regions={regions} value={region} onChange={onRegion} />
          <button type="button" className={`btn-primary${busy ? ' spin' : ''}`} onClick={onReshuffle} disabled={busy}>
            <IconRefresh size={15} />
            다시 짜기
          </button>
        </div>
      </div>

      <SubareaChips options={subareas} value={subarea} onChange={onSubarea} />

      <PurposeBar value={purpose} onChange={onPurpose} />

      <div className={`filter-box${filterOpen ? ' open' : ''}`}>
        <button
          type="button"
          className="filter-bar"
          aria-expanded={filterOpen}
          aria-controls="desktop-filter-body"
          onClick={() => setFilterOpen((value) => !value)}
        >
          <span className="fb-left">
            <IconSliders size={15} />
            <b>취향</b>
            {picked.length ? <span className="fb-picked">{picked.join(' · ')}</span> : <span className="fb-none">전체</span>}
          </span>
          <span className="fb-right">
            {filterOpen ? '닫기' : '변경'}
            <IconChevron size={14} />
          </span>
        </button>
        {filterOpen ? (
          <div className="filter-body" id="desktop-filter-body">
            <FilterChips chips={chips} onToggle={onToggleChip} />
            {picked.length ? (
              <button type="button" className="filter-reset" onClick={onClearChips}>
                선택 해제
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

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
        {course?.subarea ? (
          <p className="subnote">
            <b>AI 지수는 {course.region.name} 기준 · 동선은 {course.subarea} 중심</b>
          </p>
        ) : null}
        {course?.localNote ? <p className="subnote local-note">{course.localNote}</p> : null}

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
      />
    </aside>
  );
}
