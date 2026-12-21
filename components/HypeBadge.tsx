import type { TrustResult, Verdict } from '@/lib/types';
import { IconCheck, IconPin, IconShield, IconWarn } from './Icons';

export type BadgeVariant = 'ai' | 'neutral' | 'map' | 'chip-badge' | 'warn';

/** Maps a server-produced badge label to its Ink & Cobalt style variant. */
export function badgeVariant(label: string): BadgeVariant {
  if (label === '허수 주의') return 'warn';
  if (label === '지도 실시간 검증' || label === '지도 실시간 후보') return 'map';
  if (label === '지도 미확인') return 'neutral';
  if (label.endsWith('선택 반영') || label.endsWith('포함')) return 'chip-badge';
  if (label.startsWith('AI ')) return 'ai';
  return 'neutral';
}

export function Badge({ label }: { label: string }) {
  const variant = badgeVariant(label);
  return (
    <span className={`badge ${variant}`}>
      {variant === 'ai' ? <IconShield size={11} /> : null}
      {variant === 'map' ? <IconPin size={11} /> : null}
      {variant === 'warn' ? <IconWarn size={11} /> : null}
      {label}
    </span>
  );
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  verified: 'AI 검증',
  neutral: '근거 보통',
  hype: '허수 주의',
};

export function verdictSentence(verdict: Verdict): string {
  if (verdict === 'verified') return 'AI 추천과 여러 출처가 서로 지지하는 스팟이에요. 허수 가능성이 낮아요.';
  if (verdict === 'neutral') return '근거가 어느 정도 있지만 출처·AI 표면 수가 많지 않아요. 방문 전 한 번 더 확인해 보세요.';
  return '소수 AI 표면·단일 출처에 기댔거나 4주 유지력이 낮은 스팟이에요. 방문 전 확인을 권장해요.';
}

/** Compact verdict chip + trust bar used on cards. */
export function TrustMeter({ trust }: { trust: TrustResult }) {
  return (
    <div className={`trustbar ${trust.verdict === 'hype' ? 'hype' : trust.verdict === 'neutral' ? 'neutral' : ''}`} aria-label={`AI 신뢰도 ${trust.trustScore}%`}>
      <i style={{ width: `${Math.max(4, trust.trustScore)}%` }} />
    </div>
  );
}

export function VerdictIcon({ verdict }: { verdict: Verdict }) {
  if (verdict === 'hype') return <IconWarn size={15} />;
  if (verdict === 'neutral') return <IconCheck size={15} />;
  return <IconShield size={15} />;
}
