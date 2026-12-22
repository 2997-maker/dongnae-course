import type { Verdict } from '@/lib/types';
import { IconCheck, IconShield, IconWarn } from './Icons';

/** Human-language headline for a verdict — no scores or "허수" jargon in the UI. */
export function verdictTitle(verdict: Verdict): string {
  if (verdict === 'verified') return '여러 AI와 출처가 함께 추천했어요';
  if (verdict === 'neutral') return '근거가 아직 충분하지 않아요';
  return '출처가 적어 한 번 더 확인해 보세요';
}

export function verdictSentence(verdict: Verdict): string {
  if (verdict === 'verified') return '여러 AI 답변과 다양한 출처에서 함께 언급된 곳이에요.';
  if (verdict === 'neutral') return '추천은 있지만 언급한 AI나 인용 출처가 많지 않아요. 방문 전에 한 번 더 확인해 보세요.';
  return '소수 AI 답변과 한 곳의 출처에 주로 기대고 있어요. 방문 전에 한 번 더 확인해 보세요.';
}

export function VerdictIcon({ verdict }: { verdict: Verdict }) {
  if (verdict === 'hype') return <IconWarn size={15} />;
  if (verdict === 'neutral') return <IconCheck size={15} />;
  return <IconShield size={15} />;
}
