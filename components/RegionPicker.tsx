'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Region } from '@/lib/types';
import { compareRegionName, compareSido } from '@/lib/course/regions';
import { IconCheck, IconChevron, IconSearch } from './Icons';

type Props = {
  regions: Region[];
  value: string;
  onChange: (slug: string) => void;
  variant?: 'desktop' | 'mobile';
};

const RECENT_KEY = 'dongnae-course:recent-regions';

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 3) : [];
  } catch {
    return [];
  }
}

function writeRecent(slug: string) {
  try {
    const next = [slug, ...readRecent().filter((item) => item !== slug)].slice(0, 3);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next)); // region slug only — never Kakao data
  } catch {
    /* storage unavailable */
  }
}

type Group = { sido: Region; children: Region[]; label: string };

/** Groups sigungu under their sido: Seoul first (metropolitan-first SIDO_ORDER), children in Korean name order. */
export function buildRegionGroups(regions: Region[]): Group[] {
  const sidos = regions.filter((region) => region.level === 'sido').sort(compareSido);
  const byId = new Map<Region['id'], Region>();
  for (const sido of sidos) byId.set(sido.id, sido);
  const groups: Group[] = sidos.map((sido) => ({ sido, children: [], label: sido.name_ko }));
  const index = new Map(groups.map((group) => [group.sido.id, group]));
  const orphan: Group = { sido: { id: 'other', slug: 'other', level: 'sido', parent_id: null, name_ko: '기타', name_en: null, aliases: [], leaves: [] }, children: [], label: '기타' };
  for (const region of regions) {
    if (region.level === 'sido') continue;
    const group = region.parent_id ? index.get(region.parent_id) : undefined;
    if (group) group.children.push(region);
    else orphan.children.push(region);
  }
  for (const group of [...groups, orphan]) group.children.sort(compareRegionName);
  // Sidos with no sigungu children (제주특별자치도, 세종특별자치시, 울산광역시) are selectable themselves.
  for (const group of groups) {
    if (group.sido.slug !== 'other' && group.children.length === 0) group.children.push(group.sido);
  }
  if (orphan.children.length) groups.push(orphan);
  return groups.filter((group) => group.children.length > 0 || group.sido.slug !== 'other');
}

function matches(region: Region, query: string): boolean {
  const needle = query.replace(/\s+/g, '').toLowerCase();
  if (!needle) return true;
  const haystack = [region.name_ko, region.name_en ?? '', ...region.aliases, region.slug].join('').replace(/\s+/g, '').toLowerCase();
  return haystack.includes(needle);
}

export default function RegionPicker({ regions, value, onChange, variant = 'desktop' }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const groups = useMemo(() => buildRegionGroups(regions), [regions]);
  const selected = regions.find((region) => region.slug === value);
  const parent = selected?.parent_id ? regions.find((region) => region.id === selected.parent_id) : null;
  const buttonLabel = selected ? `${parent?.name_ko ?? ''} ${parent ? '· ' : ''}${selected.name_ko}`.trim() : regions.length ? '지역 선택' : '지역 불러오는 중…';

  // Flattened option list for keyboard navigation & rendering.
  const options = useMemo(() => {
    const flat: { region: Region; groupLabel: string }[] = [];
    const filtered = query.trim()
      ? groups.flatMap((group) => group.children.filter((region) => matches(region, query)).map((region) => ({ region, groupLabel: group.label })))
      : null;
    if (filtered) {
      for (const item of filtered) flat.push(item);
      return flat;
    }
    if (recent.length) {
      for (const slug of recent) {
        const region = regions.find((item) => item.slug === slug);
        if (region) flat.push({ region, groupLabel: '최근 선택' });
      }
    }
    for (const group of groups) {
      for (const region of group.children) flat.push({ region, groupLabel: group.label });
    }
    return flat;
  }, [groups, query, recent, regions]);

  useEffect(() => {
    if (!open) return;
    setRecent(readRecent());
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = optionRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const choose = (slug: string) => {
    writeRecent(slug);
    onChange(slug);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(options.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      const option = options[activeIndex];
      if (option) {
        event.preventDefault();
        choose(option.region.slug);
      }
    }
  };

  let lastGroup = '';
  let optionIndex = -1;
  optionRefs.current = [];

  return (
    <div className={`m-search-wrap search-wrap`} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        className={`searchbox${open ? ' open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`지역 선택: ${buttonLabel}`}
        disabled={!regions.length}
        onClick={() => setOpen((state) => !state)}
        data-variant={variant}
      >
        <span className="ico"><IconSearch size={17} /></span>
        <span className="hood-label">{buttonLabel}</span>
        <span className="chev"><IconChevron size={16} /></span>
      </button>
      {open ? (
        <div className="hood-menu">
          <input
            ref={inputRef}
            className="hood-input"
            type="search"
            inputMode="search"
            placeholder="지역·별칭 검색 (예: 강동, 천호, 수원)"
            aria-label="지역 검색"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
          />
          <div className="hood-list" role="listbox" aria-label="GenRank 84개 지역">
            {options.length === 0 ? (
              <div className="hood-empty">{regions.length ? '검색 결과가 없어요' : '지역 목록을 불러오는 중이에요'}</div>
            ) : (
              options.map(({ region, groupLabel }, index) => {
                optionIndex += 1;
                const index2 = optionIndex;
                const showGroup = groupLabel !== lastGroup;
                lastGroup = groupLabel;
                const active = region.slug === value;
                return (
                  <div key={`${groupLabel}-${region.slug}`}>
                    {showGroup ? <div className="hood-group">{groupLabel}</div> : null}
                    <button
                      ref={(el) => {
                        optionRefs.current[index2] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`hood-item${active ? ' active' : ''}${index === activeIndex ? ' ar-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(region.slug)}
                    >
                      <span className="hi-main">
                        <b>{region.name_ko}</b>
                        <span>{region.aliases.slice(0, 4).join(' · ') || region.slug}</span>
                      </span>
                      <span className="hi-check"><IconCheck size={15} /></span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
