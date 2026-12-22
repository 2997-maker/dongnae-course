'use client';

import { PURPOSES } from '@/lib/course/sectors';

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  variant?: 'desktop' | 'mobile';
};

/** 「오늘 뭐 하러 나가세요?」 — one-tap outing purpose presets (먹고 쉬기 · 취향·문화 · 꾸미기·볼일 · 바람 쐬기). */
export default function PurposeBar({ value, onChange, variant = 'desktop' }: Props) {
  return (
    <div className={`purpose ${variant}`} role="group" aria-label="오늘 뭐 하러 나가세요?">
      <span className="purpose-q">오늘 뭐 하러 나가세요?</span>
      <div className="purpose-btns">
        {PURPOSES.map((purpose) => {
          const on = value === purpose.id;
          return (
            <button
              key={purpose.id}
              type="button"
              className={`purpose-btn${on ? ' on' : ''}`}
              aria-pressed={on}
              title={purpose.hint}
              data-purpose={purpose.id}
              onClick={() => onChange(on ? null : purpose.id)}
            >
              {purpose.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
