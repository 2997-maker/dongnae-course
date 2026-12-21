'use client';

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

const LIST_NOTE = '도보 시간은 직선거리 × 1.25 우회계수 ÷ 75m/분(약 4.5km/h)으로 계산한 추정치예요. 허수 판독은 공개 규칙 기반 휴리스틱이며 사실 판정이 아닙니다.';

export default function CourseList({ course, tab, hype, selectedId, onSelect }: Props) {
  if (tab === 'warn') {
    if (!hype.length) {
      return (
        <>
          <div className="state-card" role="status">
            <h3>허수 주의로 판독된 후보가 없어요</h3>
            <p>이 지역·칩 조합의 AI 후보들은 모두 여러 표면이나 출처에서 지지받았어요.</p>
          </div>
          <div className="list-note">{LIST_NOTE}</div>
        </>
      );
    }
    return (
      <>
        {hype.map((spot) => (
          <PlaceCard key={spot.id} spot={spot} variant="warn" selected={selectedId === spot.id} onSelect={onSelect} />
        ))}
        <div className="list-note">{LIST_NOTE}</div>
      </>
    );
  }

  if (!course.stops.length) return null;

  const stopById = new Map(course.stops.map((stop) => [stop.id, stop]));
  const anchorLeg = course.legs.find((leg) => leg.fromId === 'anchor');
  const legBetween = (fromId: string, toId: string) => course.legs.find((leg) => leg.fromId === fromId && leg.toId === toId);

  return (
    <>
      <div className="start-row">
        <span className="sdot0" aria-hidden="true" />
        <span className="start-name">출발 · {course.anchor?.name ?? `${course.region.name} 중심`}</span>
        {anchorLeg ? (
          <span className="start-min">
            <IconWalk size={12} /> ~{Math.max(1, Math.round(anchorLeg.minutes))}분
          </span>
        ) : null}
      </div>
      {course.stops.map((stop, i) => {
        const previous = i > 0 ? course.stops[i - 1] : null;
        const previousId = previous?.id;
        const leg = previousId ? legBetween(previousId, stop.id) : null;
        return (
          <div key={stop.id}>
            {previous && stopById.has(previous.id) ? (
              <div className="connector">
                <span className="cline" aria-hidden="true" />
                <IconWalk size={13} />
                {leg ? <span>도보 ~{Math.max(1, Math.round(leg.minutes))}분(추정) · {Math.round(leg.meters)}m</span> : <span>좌표 미확인</span>}
              </div>
            ) : null}
            <PlaceCard spot={stop} index={i + 1} selected={selectedId === stop.id} onSelect={onSelect} />
          </div>
        );
      })}
      <div className="list-note">{LIST_NOTE}</div>
    </>
  );
}
