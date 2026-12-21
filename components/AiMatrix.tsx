'use client';

import type { AiEvidence } from '@/lib/types';
import { formatWeekRange } from '@/lib/format';
import { genrankLeafRegionUrl } from '@/lib/links';
import { IconCheck } from './Icons';

/** AI surface matrix, answer excerpts, citations and 4-week cells for one spot. */
export default function AiMatrix({ ai, regionSlug = null }: { ai: AiEvidence; regionSlug?: string | null }) {
  const mentioned = ai.matrix.filter((cell) => cell.mentioned);
  return (
    <>
      <div className="sec">
        <div className="sec-title">
          <span>AI {ai.panelSize}곳 비교 매트릭스</span>
          <span className="sec-count green">{ai.surfaceCount}/{ai.panelSize}곳 언급</span>
        </div>
        <div className="sec-sub">
          <a
            className="src-link"
            href={genrankLeafRegionUrl(ai.leaf, regionSlug)}
            target="_blank"
            rel="noopener noreferrer"
          >
            GenRank.com 지역 지수
          </a>
          {' · '}“{ai.question}”{ai.weeks ? ` · ${formatWeekRange(ai.weeks.from, ai.weeks.to)}` : ''}
        </div>
        <div className="mx">
          {ai.matrix.map((cell) => (
            <div key={cell.modelId} className={`mx-item${cell.mentioned ? ' yes' : ''}`}>
              <span className="mx-name" title={`${cell.name} · ${cell.provider}`}>{cell.name}</span>
              {cell.mentioned ? (
                <span className="mx-state yes">
                  <IconCheck size={11} />
                  {cell.rank !== null ? `${cell.rank}위` : '언급'}
                </span>
              ) : (
                <span className="mx-state no">미언급</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {mentioned.length ? (
        <div className="sec">
          <div className="sec-title">
            <span>답변 발췌 · 인용 출처</span>
            <span className="sec-count">{mentioned.length}곳 응답</span>
          </div>
          {mentioned.map((cell) => (
            <details className="mx-details" key={cell.modelId}>
              <summary>{cell.name} · 인용 {cell.citationCount}개{cell.rank !== null ? ` · ${cell.rank}위` : ''}</summary>
              <p>{cell.excerpt || '답변 발췌가 제공되지 않았어요.'}</p>
              {cell.citations.length ? (
                <ul className="cite-list">
                  {cell.citations.map((citation) => (
                    <li key={citation.url}>
                      <span className="cite-domain">{citation.domain}</span>
                      <a href={citation.url} target="_blank" rel="noopener noreferrer nofollow">{citation.title || citation.url}</a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>이 응답에 연결된 인용 출처가 없어요.</p>
              )}
            </details>
          ))}
        </div>
      ) : null}

      <div className="sec">
        <div className="sec-title">
          <span>인용 출처 · 도메인 분산</span>
          <span className="sec-count">{ai.distinctDomains}개 도메인</span>
        </div>
        {ai.citations.length ? (
          <ul className="cite-list">
            {ai.citations.map((citation) => (
              <li key={citation.domain + citation.url}>
                <span className="cite-domain">{citation.domain}</span>
                <a href={citation.url} target="_blank" rel="noopener noreferrer nofollow">{citation.title || citation.url}</a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="sec-sub">이 장소를 언급한 AI 응답에 인용 출처가 연결되어 있지 않아요.</div>
        )}
      </div>
    </>
  );
}

export function WeeksSection({ ai }: { ai: AiEvidence }) {
  if (!ai.weeks || !ai.weeks.cells.length) return null;
  return (
    <div className="sec">
      <div className="sec-title">
        <span>4주 셀 · 언급 유지력</span>
        <span className="sec-count">{formatWeekRange(ai.weeks.from, ai.weeks.to)}</span>
      </div>
      <div className="week-list">
        {ai.weeks.cells.map((cell) => {
          const rate = cell.trials ? Math.min(1, cell.mentions / cell.trials) : 0;
          return (
            <div className="week-row" key={cell.modelId}>
              <span className="week-name" title={cell.name}>{cell.name}</span>
              <span className="week-bar"><i style={{ width: `${Math.round(rate * 100)}%` }} /></span>
              <span className="week-val">
                {cell.mentions}/{cell.trials}회{cell.meanRank !== null ? ` · ${cell.meanRank.toFixed(1)}위` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
