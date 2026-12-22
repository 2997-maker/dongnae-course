'use client';

import type { CourseResponse } from '@/lib/types';
import type { CourseTab } from '@/lib/course/view';

export function SummaryLine({ summary, hasCourse }: { summary: { stops: number; minutes: number } | null; hasCourse: boolean }) {
  if (!summary) {
    return (
      <div className="sum" aria-live="polite">
        {hasCourse ? '후보 없음' : '코스 만드는 중…'}
      </div>
    );
  }
  if (!summary.stops) {
    return (
      <div className="sum" aria-live="polite">
        담은 곳 없음
      </div>
    );
  }
  return (
    <div className="sum" aria-live="polite">
      <b>{summary.stops}곳</b>
      <span className="dot" aria-hidden="true">
        ·
      </span>
      <span>도보 약 {Math.max(0, Math.round(summary.minutes))}분</span>
    </div>
  );
}

type Props = {
  course: CourseResponse | null;
  summary: { stops: number; minutes: number } | null;
  tab: CourseTab;
  /** Number of candidates whose AI evidence is 근거 부족 (not a score). */
  limitedCount: number;
  onTab: (tab: CourseTab) => void;
};

export default function SummaryTabs({ course, summary, tab, limitedCount, onTab }: Props) {
  return (
    <>
      <SummaryLine summary={summary} hasCourse={Boolean(course)} />
      <div className="seg" role="tablist" aria-label="코스 보기 방식">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'plans'}
          className={`seg-btn${tab === 'plans' ? ' active' : ''}`}
          onClick={() => onTab('plans')}
        >
          추천 코스
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'builder'}
          className={`seg-btn${tab === 'builder' ? ' active' : ''}`}
          onClick={() => onTab('builder')}
        >
          직접 담기
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'limited'}
          className={`seg-btn${tab === 'limited' ? ' active' : ''}`}
          disabled={limitedCount === 0}
          onClick={() => {
            if (limitedCount > 0) onTab('limited');
          }}
        >
          근거 부족 ({limitedCount})
        </button>
      </div>
    </>
  );
}
