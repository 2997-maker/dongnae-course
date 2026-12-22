'use client';

import type { Spot } from '@/lib/types';
import { checkHint, placeSubtitle, spotMeta } from '@/lib/placeText';
import { kakaoRouteUrl } from '@/lib/links';
import { IconPin, IconWarn } from './Icons';

type Props = {
  spot: Spot;
  index?: number | null;
  selected: boolean;
  onSelect: (id: string) => void;
  variant?: 'stop' | 'limited';
};

/**
 * Restrained place card: bold name, one quiet category/neighbourhood line, and a single quiet
 * source tag (`AI 공통` · `AI 4곳` · `실시간`). The Kakao directions link is a subtle icon on the
 * right; the full `카카오맵 길찾기` button lives in the place drawer.
 */
export default function PlaceCard({ spot, index, selected, onSelect, variant = 'stop' }: Props) {
  const meta = spotMeta(spot);
  const warn = meta.tone === 'warn' || variant === 'limited';
  const hint = warn ? checkHint(spot) : null;
  const subtitle = placeSubtitle(spot);
  const label = variant === 'limited' || index == null ? `근거 부족 후보 ${spot.name}` : `${index}번 정거장 ${spot.name}`;
  const tone = warn ? 'warn' : 'ok';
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
            {warn ? <IconWarn size={12} /> : null}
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
          title="카카오맵 길찾기"
        >
          <IconPin size={16} />
        </a>
      ) : null}
    </div>
  );
}
