import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="ab-error">
      <h1>여긴 안개 너머에 없습니다</h1>
      <p>성수 · 천호 · 군자 · 홍대 네 동네만 다루고 있습니다.</p>
      <Link href="/">성수 카페 보기</Link>
    </main>
  );
}
