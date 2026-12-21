'use client';

import type { Spot } from '@/lib/types';
import { Badge, TrustMeter } from './HypeBadge';
import { IconWarn } from './Icons';

type Props = {
  spot: Spot;
  index?: number | null;
  selected: boolean;
  onSelect: (id: string) => void;
  variant?: 'stop' | 'warn';
};

export default function PlaceCard({ spot, index, selected, onSelect, variant = 'stop' }: Props) {
  const hype = spot.trust?.verdict === 'hype';
  const isWarnCard = variant === 'warn';
  const metaParts = [spot.category];
  if (spot.kakao) metaParts.push(spot.kakao.roadAddress || spot.kakao.address);
  const reason = spot.trust?.reasons[0]?.detail;
  const shownBadges = isWarnCard
    ? spot.badges.filter((badge) => badge !== spot.trust?.summary)
    : spot.badges;

  return (
    <button
      type="button"
      className={`spot${hype ? ' warn' : ''}${selected ? ' sel' : ''}`}
      aria-current={selected ? 'true' : undefined}
      aria-label={`${isWarnCard ? '허수 주의 후보' : `${index ?? ''}번 정거장`} ${spot.name}`}
      onClick={() => onSelect(spot.id)}
    >
      <span className="num">{isWarnCard || index == null ? '!' : index}</span>
      <span className="spot-body">
        <span className="spot-top">
          <span className="spot-name">{spot.name}</span>
        </span>
        <span className="spot-meta">{metaParts.filter(Boolean).join(' · ')}</span>
        <span className="spot-badges">
          {shownBadges.slice(0, 5).map((badge) => (
            <Badge key={badge} label={badge} />
          ))}
        </span>
        {spot.trust ? <TrustMeter trust={spot.trust} /> : null}
        {hype && reason ? (
          <span className="spot-reason">
            <IconWarn size={12} />
            <span>{spot.trust?.summary} · {reason}</span>
          </span>
        ) : spot.kakao ? (
          <span className="spot-sub">{spot.kakao.address || spot.kakao.roadAddress}</span>
        ) : spot.source === 'ai' ? (
          <span className="spot-sub">지도 미확인 — 카카오 실시간 검색에서 일치하는 장소를 찾지 못했어요</span>
        ) : null}
      </span>
    </button>
  );
}
