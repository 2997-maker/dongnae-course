'use client';

import { useEffect } from 'react';
import { formatMeters, formatPct } from '@/lib/anboin/model';
import type { AreaData, AreaSummary, DatasetMeta, Kind, MethodRow } from '@/lib/anboin/types';

type Props = {
  meta: DatasetMeta;
  areas: AreaSummary[];
  area: AreaData;
  kind: Kind;
  table: MethodRow[];
  onClose: () => void;
};

export default function MethodSheet({ meta, area, kind, table, onClose }: Props) {
  const kindData = area.kinds[kind];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('ab-lock');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('ab-lock');
    };
  }, [onClose]);

  const maxDiff = table.reduce((acc, row) => Math.max(acc, row.total - row.aiCount), 0);

  return (
    <div className="ab-modal" role="dialog" aria-modal="true" aria-labelledby="ab-method-title" onClick={onClose}>
      <div className="ab-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="ab-modal-head">
          <h2 id="ab-method-title">측정 방법과 한계</h2>
          <button type="button" className="ab-sheet-close" aria-label="닫기" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.5 2.5 L13.5 13.5 M13.5 2.5 L2.5 13.5" stroke="#161616" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="ab-modal-body">
          <section>
            <h3>무엇을 비교했나</h3>
            <p>
              지금 있는 동네({area.station} 반경 {meta.radiusM}m)의 카카오 지도 등록 장소 전수와, GenRank.com이 매주 6개 AI
              모델에 같은 동네를 물어 받은 답변을 교차했습니다. AI가 이름을 한 번도 부르지 않은 가게를 “안개 너머”로
              부릅니다.
            </p>
          </section>

          <section>
            <h3>GenRank 쪽 — {meta.week}주({meta.weekStart}) · 방법론 {meta.methodology}</h3>
            <p>
              질문 “{kindData.question}”에 대한 {meta.week}주 답변 {meta.nModels}개({meta.models.join(', ')})의 합집합만
              셉니다. 4주 누적이 아닌 이번 주 답변 기준입니다.
            </p>
            <p>
              <a href={kindData.genrankUrl} target="_blank" rel="noopener noreferrer">
                GenRank 원문 — {kindData.leaf} × {kindData.regionSlug} <span aria-hidden="true">↗</span>
              </a>
            </p>
          </section>

          <section>
            <h3>카카오 쪽 — {meta.kakaoFetchedAt} 조회</h3>
            <p>
              카카오 로컬 카테고리 검색({kindData.label === '카페' ? 'CE7 카페' : 'FD6 음식점'})으로 반경 {meta.radiusM}m
              안 장소를 격자 분할해 수집했습니다. “총 {kindData.total}곳”은 카카오가 알려 준 반경 내 등록 장소 수
              (total_count), 지도 핀은 좌표가 확인된 {kindData.pinsShown}곳입니다.
            </p>
          </section>

          <section>
            <h3>이름 매칭 — 보수적으로</h3>
            <p>
              공백·기호를 지운 이름이 완전히 같거나 한쪽이 다른 쪽을 포함하고 카테고리가 맞을 때만 “AI가 본 곳”으로
              셉니다. 비슷한 이름(편집거리·토큰)은 세지 않았고, 카카오에서 이름을 찾지 못한 곳도 빠졌습니다. 그래서 AI가
              본 비율은 약간 낮게 나올 수 있습니다.
            </p>
          </section>

          <section>
            <h3>4개 동네 실측 ({meta.week}주 · 반경 {meta.radiusM}m)</h3>
            <div className="ab-method-table-wrap">
              <table className="ab-method-table">
                <thead>
                  <tr>
                    <th scope="col">동네</th>
                    <th scope="col">업종</th>
                    <th scope="col">총곳</th>
                    <th scope="col">AI가 본 곳</th>
                    <th scope="col">안개 너머</th>
                    <th scope="col">4주 누적</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((row) => (
                    <tr key={`${row.areaId}-${row.kind}`} data-current={row.areaId === area.id && row.kind === kind}>
                      <td>{row.areaName}</td>
                      <td>{row.kindLabel}</td>
                      <td>{row.total.toLocaleString('ko-KR')}</td>
                      <td>{row.aiCount}</td>
                      <td>
                        {formatPct(row.pct)}
                      </td>
                      <td>{row.fwPct != null ? formatPct(row.fwPct) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ab-modal-note">
              4주 누적은 {meta.week}주를 포함한 최근 4주 답변에 한 번이라도 이름이 오른 곳 기준입니다. 이번 주만 보면
              성수 카페도 92.7%가 안개 너머에 있습니다.
            </p>
          </section>

          <section>
            <h3>알아 둘 한계</h3>
            <ul>
              <li>카카오 로컬 응답에는 영업 상태(폐업 여부)가 없습니다. 지도에 등록돼 검색되는 곳을 그대로 셉니다.</li>
              <li>
                GenRank의 지역 질문은 구(區) 단위로 하나입니다. “{kindData.question}”이 구 대표 상권을 겨냥하면 같은 구
                안에서도 멀리 떨어진 동네(예: 광진=건대 → 군자역 800m)는 이번 주 0곳이 될 수 있습니다
                {kindData.aiCount === 0 && kindData.nearestOutside
                  ? ` — 가장 가까운 AI 언급 가게도 ${formatMeters(kindData.nearestOutside.dist)} 밖(${kindData.nearestOutside.name})`
                  : ''}
                .
              </li>
              <li>
                반경 안 모든 가게를 AI가 평가한 것이 아니라, “AI가 대답에서 이름을 불렀는가”만 봅니다. 안개 너머 가게도
                좋은 가게일 수 있습니다.
              </li>
              <li>
                이름 매칭은 카카오 키워드 검색으로 좌표를 확인하며, 같은 이름의 다른 지역 가게는 반경 밖으로 걸러냅니다.
              </li>
            </ul>
          </section>

          <section>
            <h3>다른 출품과의 차이</h3>
            <p>
              폐업·줄 서기 같은 판정이나 코스 추천이 아니라, “살아 있는 동네의 대부분을 AI가 부르지 않는다”는 사실을 그
              자리에서 커튼으로 밀어 확인하는 시각화입니다. 데이터는 정적 JSON({meta.source}, {meta.week}주)이라
              새로고침해도 빠르고, 갱신 스크립트(scripts/)로 다음 주에 다시 만들 수 있습니다.
            </p>
          </section>

          <p className="ab-modal-credit">
            출처: {meta.source} · 카카오 로컬 · 최대 안개 너머 {maxDiff.toLocaleString('ko-KR')}곳
          </p>
        </div>
      </div>
    </div>
  );
}
