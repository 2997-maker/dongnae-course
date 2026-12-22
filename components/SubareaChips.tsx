'use client';

type Props = {
  options: string[];
  value: string | null;
  onChange: (value: string | null) => void;
  variant?: 'desktop' | 'mobile';
};

/**
 * Sub-area narrowing chips (e.g. 성동구 → 전체 · 성수 · 왕십리 · 옥수 · 금호) derived from the
 * region's GenRank aliases. Selecting one shifts the Kakao search/anchor to that neighborhood;
 * the GenRank AI index itself stays at gu level (noted next to the course).
 */
export default function SubareaChips({ options, value, onChange, variant = 'desktop' }: Props) {
  if (!options.length) return null;
  return (
    <div className={`subchips ${variant}`} role="group" aria-label="동네 선택">
      <button
        type="button"
        className={`subchip${value === null ? ' on' : ''}`}
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        전체
      </button>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={`subchip${value === option ? ' on' : ''}`}
          aria-pressed={value === option}
          onClick={() => onChange(value === option ? null : option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
