import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="ab-error">
      <h1>여긴 안개 너머에 없습니다</h1>
      <p>찾으시는 주소가 없습니다. 지도에서 역·동네·주소로 검색해 보세요.</p>
      <Link href="/">지도 열기</Link>
    </main>
  );
}
