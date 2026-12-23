'use client';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="ab-error">
      <h1>안개가 잠시 짙어졌습니다</h1>
      <p>지도를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>
      <button type="button" onClick={reset}>
        다시 불러오기
      </button>
    </main>
  );
}
