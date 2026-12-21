'use client';

import type { Spot } from '@/lib/types';
import { checkHint, isHypeSpot, placeSubtitle, spotMeta } from '@/lib/placeText';
import { IconCheck, IconWarn } from './Icons';

type Props = {
  spot: Spot;
  index?: number | null;
  selected: boolean;
  onSelect: (id: string) => void;
  variant?: 'stop' | 'warn';
};

/**
 * Restrained place card: bold name, one quiet category/neighbourhood line, and a single
 * meta line with a tiny icon — no green progress bar or badge boxes.
 */
export default function PlaceCard({ spot, index, selected, onSelect, variant = 'stop' }: Props) {
  const warn = variant === 'warn' || isHypeSpot(spot);
  const meta = spotMeta(spot);
  const hint = warn ? checkHint(spot) : null;
  const subtitle = placeSubtitle(spot);
  const label = variant === 'warn' || index == null ? `확인 필요 후보 ${spot.name}` : `${index}번 정거장 ${spot.name}`;

  return (
    <button
      type="button"
      className={`stop-card${selected ? ' sel' : ''}${warn ? ' warn' : ''}`}
      aria-current={selected ? 'true' : undefined}
      aria-label={label}
      onClick={() => onSelect(spot.id)}
    >
      <span className="sc-body">
        <span className="sc-name">{spot.name}</span>
        <span className="sc-cat">{subtitle}</span>
        <span className={`sc-meta${warn ? ' warn' : ' ok'}`}>
          {warn ? <IconWarn size={12} /> : <IconCheck size={12} />}
          <span>{meta.text}</span>
        </span>
        {warn && hint ? <span className="sc-hint">{hint}</span> : null}
      </span>
    </button>
  );
}
