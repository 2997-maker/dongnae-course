'use client';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="app" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="state-card error" role="alert" style={{ maxWidth: 420 }}>
        <h3>화면을 표시하지 못했어요</h3>
        <p>일시적인 오류가 발생했습니다. 다시 시도해 주세요. 문제가 계속되면 새로고침하거나 잠시 후 다시 방문해 주세요.</p>
        {error.digest ? <p>오류 코드: {error.digest}</p> : null}
        <div className="state-actions">
          <button type="button" className="btn-primary" onClick={reset}>다시 시도</button>
        </div>
      </div>
    </div>
  );
}
