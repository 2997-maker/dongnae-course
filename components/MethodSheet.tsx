'use client';

import { useEffect } from 'react';
import { formatPct } from '@/lib/anboin/model';
import { genrankLeafRegionUrl } from '@/lib/links';
import type { DatasetMeta, Kind, LiveRegion, MethodRow } from '@/lib/anboin/types';

type Props = {
  meta: DatasetMeta;
  kind: Kind;
  /** 지금 화면이 속한 시군구 (실시간 응답에서) — 질문·GenRank 원문 링크에 쓴다 */
  region: LiveRegion | null;
  table: MethodRow[];
  nation: {
    week: string;
    weekStart: string;
    nModels: number;
    regions: number;
    sigungu: number;
    mentions: number;
    matched: number;
  };
  onClose: () => void;
};

export default function MethodSheet({ meta, kind, region, table, nation, onClose }: Props) {
  const kindLabel = kind === 'cafe' ? '카페' : '음식점';
  const question = region?.question ?? null;
  const leaf = region?.leaf ?? null;
  const regionUrl = region && leaf ? genrankLeafRegionUrl(leaf, region.slug) : null;
  const currentRow = region ? table.find((row) => row.regionSlug === region.slug && row.kind === kind) ?? null : null;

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
              지금 화면에 보이는 카카오 지도 등록 장소와, GenRank.com이 매주 6개 AI 모델에 지역을 물어 받은 답변을
              교차했습니다. AI가 이름을 한 번도 부르지 않은 가게를 “안개 너머”로 부릅니다. 지도를 움직이거나
              역·동네·주소를 검색하면 그 화면 기준으로 바로 다시 셉니다.
            </p>
          </section>

          <section>
            <h3>GenRank 쪽 — {meta.week}주({meta.weekStart}) · 방법론 {meta.methodology}</h3>
            {question ? (
              <p>
                질문 “{question}”에 대한 {meta.week}주 답변 {meta.nModels}개({meta.models.join(', ')})의 합집합만
                셉니다. 4주 누적이 아닌 이번 주 답변 기준입니다.
              </p>
            ) : (
              <p>
                GenRank 지역 질문 {nation.regions}개(카페·음식점 {nation.regions * 2}개)에
                대한 {meta.week}주 답변 {meta.nModels}개({meta.models.join(', ')})의 합집합만 셉니다. 화면이 어느
                시군구에 들어오면 그 지역의 질문을 여기에 보여 드립니다.
              </p>
            )}
            {regionUrl && region && (
              <p>
                <a href={regionUrl} target="_blank" rel="noopener noreferrer">
                  GenRank 원문 — {leaf} × {region.slug} <span aria-hidden="true">↗</span>
                </a>
              </p>
            )}
          </section>

          <section>
            <h3>카카오 쪽 — {meta.kakaoFetchedAt} 조회</h3>
            <p>
              지금 화면의 바운딩박스로 카카오 로컬 카테고리 검색({kind === 'cafe' ? 'CE7 카페' : 'FD6 음식점'}, 최대
              3페이지 45곳)을 불러 공식 장소 수(total_count)를 “총 N곳”으로 씁니다. 지도에 그린 핀은 좌표가 확인된
              최대 45곳과 화면 안 AI 언급 가게이며, “지도 핀 N곳 · 전체 N곳”으로 정직하게 병기합니다.
            </p>
          </section>

          <section>
            <h3>이름 매칭 — 보수적으로</h3>
            <p>
              전국 GenRank 캐시는 답변에서 이름을 부른 가게를 카카오 키워드 검색으로 좌표까지 확인할 때, 공백·기호를
              지운 이름이 완전히 같거나 한쪽이 다른 쪽을 포함하고 주소의 시군구가 맞을 때만 채택했습니다. 비슷한
              이름(편집거리·토큰)은 세지 않았고, 카카오에서 이름을 찾지 못한 곳도 빠졌습니다. 그래서 AI가 본 비율은
              약간 낮게 나올 수 있습니다. 화면에서는 카카오 문서의 장소 id로 캐시와 맞붙입니다.
            </p>
          </section>

          <section>
            <h3>대표 4개 동네 실측 ({meta.week}주 · 반경 {meta.radiusM}m)</h3>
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
                    <tr
                      key={`${row.areaId}-${row.kind}`}
                      data-current={currentRow !== null && row.areaId === currentRow.areaId && row.kind === kind}
                    >
                      <td>{row.areaName}</td>
                      <td>{row.kindLabel}</td>
                      <td>{row.total.toLocaleString('ko-KR')}</td>
                      <td>{row.aiCount}</td>
                      <td>{formatPct(row.pct)}</td>
                      <td>{row.fwPct != null ? formatPct(row.fwPct) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ab-modal-note">
              대표 4개 동네(성수·천호·군자·홍대)는 반경 {meta.radiusM}m 전수 정밀 표본입니다. 지금 화면의 수치는 화면에
              보이는 등록 장소 기준 실시간 값이라 표와 범위가 다릅니다. 4주 누적은 {meta.week}주를 포함한 최근 4주
              답변에 한 번이라도 이름이 오른 곳 기준입니다.
            </p>
          </section>

          <section>
            <h3>지도와 검색 — 고정 동네 없이, 지금 화면을 실시간으로</h3>
            <p>
              첫 화면은 고정 동네 없이 성수 일대(37.5445, 127.0560)에서 시작하는 하나의 지도입니다. 지도를
              드래그·확대하면 멈춘 화면(idle, 450ms 디바운스)의 바운딩박스로 카카오 로컬 category 검색을 불러 다시
              셉니다. 검색창에 역·동네·주소를 입력하면 카카오 로컬 keyword 검색(필요시 address 검색 1회)으로 상위
              결과를 돌려주고, 고른 곳으로 지도가 이동해 바로 다시 셉니다. 상단의 옛 동네 주소(/seongsu,
              /cheonho, /gunja, /hongdae, /seongsu/cafe …)도 같은 지도를 그 동네 좌표에서 열어 줍니다. 내 위치
              버튼은 지금 계신 곳으로 지도를 옮깁니다.
            </p>
            <p>
              전국 캐시는 GenRank {nation.week}주 지역 질문 {nation.regions}곳(67개 시군구 + 제주·세종·울산) ×
              카페·음식점 = {nation.regions * 2}개 질문에서 6개 모델이 이름을 부른{' '}
              {nation.mentions.toLocaleString('ko-KR')}건 중 카카오 좌표를 확인한 {nation.matched.toLocaleString('ko-KR')}
              곳입니다. 좌표를 확인하지 못한 나머지는 화면 안 AI 수에 들어가지 않으므로 “안 보임” 비율은 약간 낮게
              나올 수 있습니다.
            </p>
            <p>
              너무 넓게 축소하면(화면 폭 3km 초과) 과호출을 막기 위해 조회하지 않고 “지도를 조금 더 확대해 달라”는
              안내만 보여 줍니다. 같은 화면은 10분 메모리 캐시 + CDN 캐시(1시간)를 재사용합니다.
            </p>
          </section>

          <section>
            <h3>알아 둘 한계</h3>
            <ul>
              <li>카카오 로컬 응답에는 영업 상태(폐업 여부)가 없습니다. 지도에 등록돼 검색되는 곳을 그대로 셉니다.</li>
              <li>
                GenRank의 지역 질문은 구(區) 단위로 하나입니다. 구 대표 상권을 겨냥한 질문이라, 같은 구 안에서도
                멀리 떨어진 동네는 이번 주 0곳이 될 수 있습니다(예: 광진구 질문 “건대 카페 추천해 줘”와 군자역
                주변).
              </li>
              <li>
                반경 안 모든 가게를 AI가 평가한 것이 아니라, “AI가 대답에서 이름을 불렀는가”만 봅니다. 안개 너머
                가게도 좋은 가게일 수 있습니다.
              </li>
              <li>
                이름 매칭은 카카오 키워드 검색으로 좌표를 확인하며, 같은 이름의 다른 지역 가게는 반경 밖으로
                걸러냅니다.
              </li>
            </ul>
          </section>

          <section>
            <h3>다른 출품과의 차이</h3>
            <p>
              폐업·줄 서기 같은 판정이나 코스 추천이 아니라, “살아 있는 동네의 대부분을 AI가 부르지 않는다”는 사실을
              그 자리에서 커튼으로 밀어 확인하는 시각화입니다. GenRank 전국 캐시는 정적 JSON({meta.source},{' '}
              {meta.week}주)이라 빠르고, 카카오 장소는 화면을 움직일 때 실시간으로 부릅니다. 갱신
              스크립트(scripts/)로 다음 주에 다시 만들 수 있습니다.
            </p>
          </section>

          <p className="ab-modal-credit">
            출처: {meta.source} · 카카오 로컬 · 최대 안개 너머 {maxDiff.toLocaleString('ko-KR')}곳 · 지금 화면 {kindLabel}
            {region ? ` · ${region.sido} ${region.name}` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
