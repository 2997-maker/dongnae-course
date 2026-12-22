'use client';

import type { Spot } from '@/lib/types';
import { checkHint, placeSubtitle, spotMeta } from '@/lib/placeText';
import { kakaoRouteUrl } from '@/lib/links';
import { IconCheck, IconWarn } from './Icons';

type Props = {
  spot: Spot;
  index?: number | null;
  selected: boolean;
  onSelect: (id: string) => void;
  variant?: 'stop' | 'limited';
};

/**
 * Restrained place card: bold name, one quiet category/neighbourhood line, and a single
 * tier meta line (AI 공통 추천 / 취향·숨은 후보 / 근거 부족) — no green progress bar or badge boxes.
 * Located stops carry a crisp `카카오맵 길찾기` external link (the card itself stays a button).
 */
export default function PlaceCard({ spot, index, selected, onSelect, variant = 'stop' }: Props) {
  const meta = spotMeta(spot);
  const warn = meta.tone === 'warn' || variant === 'limited';
  const hint = warn ? checkHint(spot) : null;
  const subtitle = placeSubtitle(spot);
  const label = variant === 'limited' || index == null ? `근거 부족 후보 ${spot.name}` : `${index}번 정거장 ${spot.name}`;
  const tone = warn ? 'warn' : meta.tier === 'common' ? 'ok' : 'hidden';
  const routeUrl = variant === 'stop' ? kakaoRouteUrl(spot.name, spot.lat, spot.lng) : null;

  return (
    <div className={`stop-item${selected ? ' sel' : ''}`}>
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
          <span className={`sc-meta ${tone}`}>
            {warn ? <IconWarn size={12} /> : <IconCheck size={12} />}
            <span>{meta.text}</span>
          </span>
          {warn && hint ? <span className="sc-hint">{hint}</span> : null}
        </span>
      </button>
      {routeUrl ? (
        <a
          className="sc-route"
          href={routeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${spot.name} 카카오맵 길찾기`}
        >
          카카오맵 길찾기
        </a>
      ) : null}
    </div>
  );
}
