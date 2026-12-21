'use client';

import type { CourseResponse } from '@/lib/types';

export function SummaryLine({ course, loading }: { course: CourseResponse | null; loading?: boolean }) {
  if (!course) {
    return (
      <div className="sum" aria-live="polite">
        {loading ? '코스 만드는 중…' : '코스를 불러오면 여기에 요약돼요'}
      </div>
    );
  }
  if (!course.stops.length) {
    return (
      <div className="sum" aria-live="polite">
        후보 없음
      </div>
    );
  }
  return (
    <div className="sum" aria-live="polite">
      <b>{course.stops.length}곳</b>
      <span className="dot" aria-hidden="true">
        ·
      </span>
      <span>도보 약 {Math.max(0, Math.round(course.totalWalkingMin))}분</span>
    </div>
  );
}

type Props = {
  course: CourseResponse | null;
  tab: 'course' | 'warn';
  /** Number of candidate places that need a second check (not a score). */
  hypeCount: number;
  onTab: (tab: 'course' | 'warn') => void;
};

export default function SummaryTabs({ course, tab, hypeCount, onTab }: Props) {
  return (
    <>
      <SummaryLine course={course} loading={!course} />
      <div className="seg" role="tablist" aria-label="코스 결과 보기">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'course'}
          className={`seg-btn${tab === 'course' ? ' active' : ''}`}
          onClick={() => onTab('course')}
        >
          추천 코스
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'warn'}
          className={`seg-btn${tab === 'warn' ? ' active' : ''}`}
          disabled={hypeCount === 0}
          onClick={() => {
            if (hypeCount > 0) onTab('warn');
          }}
        >
          확인 필요 ({hypeCount})
        </button>
      </div>
    </>
  );
}
