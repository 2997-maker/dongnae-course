'use client';

import type { CourseResponse } from '@/lib/types';
import { IconWarn } from './Icons';

export function SummaryLine({ course, loading }: { course: CourseResponse | null; loading?: boolean }) {
  if (!course) {
    return <div className="sum" aria-live="polite">{loading ? '코스 만드는 중…' : '코스를 불러오면 여기에 요약돼요'}</div>;
  }
  const items = [
    `${course.stops.length}곳`,
    `총 도보 ${Math.max(0, Math.round(course.totalWalkingMin))}분(추정)`,
    course.avgTrust !== null ? `평균 AI 신뢰도 ${course.avgTrust}%` : null,
  ].filter((item): item is string => Boolean(item));
  return (
    <div className="sum" aria-live="polite" title={items.join(' · ')}>
      {items.map((item, index) => (
        <span key={item}>
          {index > 0 ? <span className="dot">·</span> : null}
          {index === 0 ? <b>{item}</b> : item}
        </span>
      ))}
    </div>
  );
}

type Props = {
  course: CourseResponse | null;
  tab: 'course' | 'warn';
  hypeCount: number;
  onTab: (tab: 'course' | 'warn') => void;
  labels: { course: string; warn: string };
};

export default function SummaryTabs({ course, tab, hypeCount, onTab, labels }: Props) {
  return (
    <>
      <SummaryLine course={course} />
      <div className="seg" role="tablist" aria-label="코스 결과 보기">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'course'}
          className={`seg-btn${tab === 'course' ? ' active' : ''}`}
          onClick={() => onTab('course')}
        >
          {labels.course}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'warn'}
          className={`seg-btn${tab === 'warn' ? ' active warn' : ''}`}
          onClick={() => onTab('warn')}
        >
          <IconWarn size={12} />
          {labels.warn}{hypeCount > 0 ? ` ${hypeCount}` : ''}
        </button>
      </div>
    </>
  );
}
