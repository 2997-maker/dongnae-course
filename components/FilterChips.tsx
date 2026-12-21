'use client';

import type { ChipsState } from '@/lib/types';
import { MAX_PER_SECTOR, SECTORS, type SectorKey } from '@/lib/course/sectors';

type Props = {
  chips: ChipsState;
  onToggle: (sector: SectorKey, chipId: string) => void;
  variant?: 'desktop' | 'mobile';
};

/**
 * 4 sectors × 0~2 chips. Once a sector has two selections, the remaining chips are dimmed
 * (`off`, aria-disabled) and clicks are ignored — matching the prototype rule.
 */
export default function FilterChips({ chips, onToggle, variant = 'desktop' }: Props) {
  if (variant === 'mobile') {
    return (
      <div className="m-chips" aria-label="취향 칩 필터">
        {SECTORS.map((sector, index) => {
          const picked = chips[sector.key];
          return (
            <div className="m-chiprow" key={sector.key} role="group" aria-label={`${sector.label} (최대 ${MAX_PER_SECTOR}개)`}>
              {index > 0 ? <span className="m-sep" aria-hidden="true" /> : null}
              <span className={`m-slabel${picked.length ? ' on' : ''}`}>
                {sector.label}
                <i>{picked.length}/{MAX_PER_SECTOR}</i>
              </span>
              {sector.chips.map((chip) => {
                const on = picked.includes(chip.id);
                const off = !on && picked.length >= MAX_PER_SECTOR;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className={`chip${on ? ' on' : ''}${off ? ' off' : ''}${chip.kind === 'rule' ? ' rule' : ''}`}
                    aria-pressed={on}
                    aria-disabled={off || undefined}
                    data-sector={sector.key}
                    data-chip={chip.id}
                    title={chip.kind === 'rule' ? `${sector.label} 칩은 코스 구성 규칙으로 사용돼요` : undefined}
                    onClick={() => {
                      if (!off) onToggle(sector.key, chip.id);
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="filters" aria-label="취향 칩 필터">
      {SECTORS.map((sector) => {
        const picked = chips[sector.key];
        return (
          <div className="frow" key={sector.key} role="group" aria-label={`${sector.label} (최대 ${MAX_PER_SECTOR}개)`}>
            <span className={`flabel${picked.length ? ' on' : ''}`} title={sector.hint}>
              <b>{sector.label}</b>
              <i>{picked.length}/{MAX_PER_SECTOR}</i>
            </span>
            <div className="chips">
              {sector.chips.map((chip) => {
                const on = picked.includes(chip.id);
                const off = !on && picked.length >= MAX_PER_SECTOR;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className={`chip${on ? ' on' : ''}${off ? ' off' : ''}${chip.kind === 'rule' ? ' rule' : ''}`}
                    aria-pressed={on}
                    aria-disabled={off || undefined}
                    data-sector={sector.key}
                    data-chip={chip.id}
                    title={chip.kind === 'rule' ? `${sector.label} 칩은 코스 구성 규칙으로 사용돼요` : undefined}
                    onClick={() => {
                      if (!off) onToggle(sector.key, chip.id);
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
