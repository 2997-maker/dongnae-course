'use client';

import { formatMeters, formatPct } from '@/lib/anboin/model';
import type { FirstSnapshot, SnapshotKind } from '@/lib/anboin/copy';

/**
 * 지도 자리에 먼저 그리는 정적 실측 프리뷰 (서버 렌더 · 카카오 지도 JS 로드 전).
 * 왼쪽은 AI가 본 곳, 오른쪽은 안개 커튼 뒤 안개 너머 가게 — 실제 지도가 뜨면 사라진다.
 */
export default function SnapshotPreview({ snapshot, kind }: { snapshot: FirstSnapshot; kind: SnapshotKind }) {
  return (
    <div className="ab-preview" data-kind={kind.kind}>
      <div className="ab-preview-ai">
        <p className="ab-preview-kicker">
          {snapshot.station} 반경 {snapshot.radiusM}m · {kind.label} {kind.total}곳 · {snapshot.week}주
        </p>
        <p className="ab-preview-big">
          <strong>{formatPct(kind.pct)}</strong>
          <span>안 보임</span>
        </p>
        <p className="ab-preview-line">
          AI {snapshot.nModels}개 모델이 이름을 부른 곳은 {kind.aiCount}곳, 나머지 {kind.invisible}곳은 안개 너머에 있습니다.
        </p>
        <ul className="ab-preview-list">
          {kind.aiStores.slice(0, 3).map((s) => (
            <li key={s.id}>
              {s.name}
              <small>
                {s.models}개 모델{s.rank ? ` · ${s.rank}위` : ''}
              </small>
            </li>
          ))}
        </ul>
      </div>
      <div className="ab-preview-fog">
        <p className="ab-preview-kicker">안개 너머 · AI가 한 번도 부르지 않은 가게</p>
        <ul className="ab-preview-list">
          {kind.fogStores.slice(0, 5).map((s) => (
            <li key={s.id}>
              {s.name}
              {s.nearest && (
                <small>
                  AI가 부른 {s.nearest.name}에서 {formatMeters(s.nearest.dist)}
                </small>
              )}
            </li>
          ))}
        </ul>
        <p className="ab-preview-hint">커튼을 왼쪽으로 밀면 안개가 걷힙니다</p>
      </div>
    </div>
  );
}
