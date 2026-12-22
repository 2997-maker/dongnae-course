import type { TrustTier } from '@/lib/types';
import { IconCheck, IconShield, IconWarn } from './Icons';

/** Calm, honest tier headline — no scores or hype jargon in the UI. */
export function tierTitle(tier: TrustTier): string {
  if (tier === 'common') return 'AI 공통 추천';
  if (tier === 'hidden') return '취향·숨은 후보';
  return '근거 부족';
}

export function tierSentence(tier: TrustTier): string {
  if (tier === 'common') return '여러 AI 답변에서 함께 추천된 곳이에요.';
  if (tier === 'hidden') return '일부 AI 답변에서 추천된 덜 알려진 후보예요. 방문 전에 지도와 영업 정보를 한 번 확인해 보세요.';
  return '추천한 AI 표면이나 인용 출처가 적어요. 방문 전에 한 번 더 확인해 보세요.';
}

export function TierIcon({ tier }: { tier: TrustTier }) {
  if (tier === 'limited') return <IconWarn size={15} />;
  if (tier === 'hidden') return <IconCheck size={15} />;
  return <IconShield size={15} />;
}
