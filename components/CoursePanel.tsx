'use client';

import type { HealthResponse, Spot } from '@/lib/types';
import type { ApiRequestError } from '@/lib/client/api';
import type { CourseResponse } from '@/lib/types';
import type { ChipsState } from '@/lib/types';
import type { Region } from '@/lib/types';
import type { SectorKey } from '@/lib/course/sectors';
import { formatUpdatedAt } from '@/lib/format';
import FilterChips from './FilterChips';
import RegionPicker from './RegionPicker';
import CourseList from './CourseList';
import SummaryTabs from './SummaryTabs';
import { EmptyState, ErrorState, SetupNotice, Skeleton } from './States';
import { IconClock, IconPinMark, IconRefresh, IconWarn } from './Icons';

export type PanelStatus = 'loading' | 'ready' | 'error' | 'empty';

type Props = {
  regions: Region[];
  region: string;
  onRegion: (slug: string) => void;
  chips: ChipsState;
  onToggleChip: (sector: SectorKey, chipId: string) => void;
  onReshuffle: () => void;
  busy: boolean;
  health: HealthResponse | null;
  course: CourseResponse | null;
  status: PanelStatus;
  showSkeleton: boolean;
  error: ApiRequestError | null;
  onRetry: () => void;
  tab: 'course' | 'warn';
  onTab: (tab: 'course' | 'warn') => void;
  hype: Spot[];
  selectedId: string | null;
  onSelectSpot: (id: string) => void;
  onClearChips: () => void;
};

export default function CoursePanel(props: Props) {
  const {
    regions, region, onRegion, chips, onToggleChip, onReshuffle, busy, health, course, status,
    showSkeleton, error, onRetry, tab, onTab, hype, selectedId, onSelectSpot, onClearChips,
  } = props;

  const keyMissing = health != null && (!health.genrank || !health.kakaoLocal);
  const nearLimit = course?.quota?.nearLimit ?? health?.quota.nearLimit ?? false;
  const exhausted = course?.quota?.exhausted ?? health?.quota.exhausted ?? false;

  return (
    <aside className="panel" aria-label="코스 패널">
      <div className="panel-head">
        <div className="brand">
          <span className="logo"><IconPinMark size={24} /></span>
          <b>동네 AI 코스</b>
        </div>
        <span className="brand-sub">AI 지수 × 카카오 실시간</span>
      </div>

      <div className="search-wrap">
        <div className="search-row">
          <RegionPicker regions={regions} value={region} onChange={onRegion} />
          <button type="button" className={`btn-primary${busy ? ' spin' : ''}`} onClick={onReshuffle} disabled={busy}>
            <IconRefresh size={15} />
            코스 다시 짜기
          </button>
        </div>
      </div>

      <FilterChips chips={chips} onToggle={onToggleChip} variant="desktop" />
      <div className="panel-divider" />

      <div className="tabs-row">
        <SummaryTabs course={course} tab={tab} hypeCount={hype.length} onTab={onTab} labels={{ course: '코스', warn: '허수 주의' }} />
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

      <div className="list" role="tabpanel" aria-label={tab === 'course' ? '추천 코스 목록' : '허수 주의 후보 목록'}>
        {keyMissing && health && !course ? <SetupNotice health={health} /> : null}

        {status === 'error' ? (
          error?.code === 'NOT_CONFIGURED' && health ? <SetupNotice health={health} /> : <ErrorState error={error} onRetry={onRetry} />
        ) : status === 'empty' ? (
          <EmptyState onClearChips={onClearChips} />
        ) : status === 'loading' && showSkeleton ? (
          <Skeleton />
        ) : course ? (
          <CourseList course={course} tab={tab} hype={hype} selectedId={selectedId} onSelect={onSelectSpot} />
        ) : status === 'loading' ? (
          <Skeleton />
        ) : null}
      </div>

      <div className="panel-foot">
        <span className="foot-src">출처: GenRank.com</span>
        <span>마지막 갱신 {formatUpdatedAt(course?.updatedAt)}</span>
        <span>지도 실시간</span>
      </div>
    </aside>
  );
}
