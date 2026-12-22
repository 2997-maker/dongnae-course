'use client';

import type { ChipsState } from '@/lib/types';
import { MAX_PER_SECTOR, SECTORS, type SectorKey } from '@/lib/course/sectors';

type Props = {
  chips: ChipsState;
  onToggle: (sector: SectorKey, chipId: string) => void;
  variant?: 'desktop' | 'sheet';
};

const SOURCE_TITLE: Record<string, string> = {
  genrank: 'GenRank AI 지수 연동',
  kakao: '카카오 지도 실시간 검색',
};

function ChipLegend() {
  return (
    <div className="chip-legend" aria-hidden="true">
      <span><i className="csrc genrank" />AI 지수 연동</span>
      <span><i className="csrc kakao" />지도 실시간</span>
    </div>
  );
}

function ChipButtons({ chips, onToggle, sectorKey }: { chips: ChipsState; onToggle: Props['onToggle']; sectorKey: SectorKey }) {
  const sector = SECTORS.find((item) => item.key === sectorKey)!;
  const picked = chips[sector.key];
  return (
    <div className="chips">
      {sector.chips.map((chip) => {
        const on = picked.includes(chip.id);
        const off = !on && picked.length >= MAX_PER_SECTOR;
        const source = chip.dataSource;
        return (
          <button
            key={chip.id}
            type="button"
            className={`chip${on ? ' on' : ''}${off ? ' off' : ''}${chip.kind === 'rule' ? ' rule' : ''}`}
            aria-pressed={on}
            aria-disabled={off || undefined}
            data-sector={sector.key}
            data-chip={chip.id}
            data-source={source}
            title={source ? SOURCE_TITLE[source] : chip.kind === 'rule' ? `${sector.label} 칩은 코스 구성 규칙으로 사용돼요` : undefined}
            onClick={() => {
              if (!off) onToggle(sector.key, chip.id);
            }}
          >
            {source ? <i className={`csrc ${source}`} aria-hidden="true" /> : null}
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 4 sectors × 0~2 chips. Once a sector has two selections, the remaining chips are dimmed
 * (`off`, aria-disabled) and clicks are ignored. Chips backed by GenRank AI leaves carry a
 * solid cobalt dot; Kakao-realtime-only chips carry a hollow dot (see the tiny legend).
 */
export default function FilterChips({ chips, onToggle, variant = 'desktop' }: Props) {
  if (variant === 'sheet') {
    return (
      <div className="fchips" aria-label="취향 칩 필터">
        <ChipLegend />
        {SECTORS.map((sector) => {
          const picked = chips[sector.key];
          return (
            <section className="fgroup" key={sector.key} role="group" aria-label={`${sector.label} (최대 ${MAX_PER_SECTOR}개)`}>
              <header className="fgroup-head">
                <b>{sector.label}</b>
                <span className={picked.length ? 'on' : undefined}>
                  {picked.length}/{MAX_PER_SECTOR}
                </span>
              </header>
              <p className="fgroup-hint">{sector.hint}</p>
              <ChipButtons chips={chips} onToggle={onToggle} sectorKey={sector.key} />
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="filters" aria-label="취향 칩 필터">
      <ChipLegend />
      {SECTORS.map((sector) => {
        const picked = chips[sector.key];
        return (
          <div className="frow" key={sector.key} role="group" aria-label={`${sector.label} (최대 ${MAX_PER_SECTOR}개)`}>
            <span className={`flabel${picked.length ? ' on' : ''}`} title={sector.hint}>
              <b>{sector.label}</b>
              <i>
                {picked.length}/{MAX_PER_SECTOR}
              </i>
            </span>
            <ChipButtons chips={chips} onToggle={onToggle} sectorKey={sector.key} />
          </div>
        );
      })}
    </div>
  );
}
