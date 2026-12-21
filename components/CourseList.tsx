'use client';

import { Fragment } from 'react';
import type { CourseResponse, Spot } from '@/lib/types';
import PlaceCard from './PlaceCard';
import { IconWalk } from './Icons';

type Props = {
  course: CourseResponse;
  tab: 'course' | 'warn';
  hype: Spot[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export default function CourseList({ course, tab, hype, selectedId, onSelect }: Props) {
  if (tab === 'warn') {
    if (!hype.length) {
      return (
        <div className="warn-list">
          <div className="state-card" role="status">
            <h3>확인 필요 후보가 없어요</h3>
            <p>이 조합의 AI 후보들은 모두 여러 출처에서 지지받았어요.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="warn-list">
        <p className="warn-intro">AI가 추천했지만 근거가 약한 후보예요. 방문 전에 한 번 더 확인해 보세요.</p>
        {hype.map((spot) => (
          <div className="tl-row tl-cand" key={spot.id}>
            <span className="tl-rail" aria-hidden="true">
              <span className="tl-cand-dot" />
            </span>
            <PlaceCard spot={spot} variant="warn" selected={selectedId === spot.id} onSelect={onSelect} />
          </div>
        ))}
      </div>
    );
  }

  if (!course.stops.length) return null;

  const stopById = new Map(course.stops.map((stop) => [stop.id, stop]));
  const anchorLeg = course.legs.find((leg) => leg.fromId === 'anchor');
  const legBetween = (fromId: string, toId: string) => course.legs.find((leg) => leg.fromId === fromId && leg.toId === toId);

  return (
    <div className="tl">
      <div className="tl-row tl-start">
        <span className="tl-rail" aria-hidden="true">
          <span className="tl-origin" />
        </span>
        <div className="tl-start-body">
          <span className="tl-start-name">출발 · {course.anchor?.name ?? `${course.region.name} 중심`}</span>
          {anchorLeg ? (
            <span className="tl-walk-min">
              <IconWalk size={13} /> 약 {Math.max(1, Math.round(anchorLeg.minutes))}분
            </span>
          ) : null}
        </div>
      </div>
      {course.stops.map((stop, i) => {
        const previous = i > 0 ? course.stops[i - 1] : null;
        const leg = previous && stopById.has(previous.id) ? legBetween(previous.id, stop.id) : null;
        return (
          <Fragment key={stop.id}>
            {previous ? (
              <div className="tl-row tl-leg">
                <span className="tl-rail" aria-hidden="true" />
                <span className="tl-walk">
                  <IconWalk size={13} />
                  {leg ? `도보 약 ${Math.max(1, Math.round(leg.minutes))}분 · ${Math.round(leg.meters)}m` : '좌표 미확인'}
                </span>
              </div>
            ) : null}
            <div className="tl-row tl-stop">
              <span className="tl-rail" aria-hidden="true">
                <span className="tl-num">{i + 1}</span>
              </span>
              <PlaceCard spot={stop} index={i + 1} selected={selectedId === stop.id} onSelect={onSelect} />
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
