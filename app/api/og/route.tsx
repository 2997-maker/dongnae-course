import { ImageResponse } from 'next/og';
import { isValidRegionSlug } from '@/lib/genrank/slug';
import { snapshotRegion } from '@/lib/regionsSnapshot';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INK = '#18181B';
const COBALT = '#2563EB';
const MIST = '#F4F5F7';
const WHITE = '#FFFFFF';
const SLATE = '#4B5563';

type LoadedFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: 'normal' };
let fontsPromise: Promise<LoadedFont[]> | null = null;

/** Bundled Pretendard subsets (Hangul for the 84 region names + fixed copy) — no network at request time. */
async function loadFonts(): Promise<LoadedFont[]> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const load = async (file: string) => {
        try {
          const response = await fetch(new URL(file, import.meta.url), { cache: 'force-cache' });
          return response.ok ? await response.arrayBuffer() : null;
        } catch {
          return null;
        }
      };
      const [bold, regular] = await Promise.all([load('./fonts/Pretendard-Bold.otf'), load('./fonts/Pretendard-Regular.otf')]);
      const fonts: LoadedFont[] = [];
      if (bold) fonts.push({ name: 'Pretendard', data: bold, weight: 700, style: 'normal' });
      if (regular) fonts.push({ name: 'Pretendard', data: regular, weight: 400, style: 'normal' });
      return fonts;
    })();
  }
  return fontsPromise;
}

/** 1200×630 Open Graph image in the Ink & Cobalt palette. `?region=seoul-gangdong` personalizes the heading. */
export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('region') ?? '';
  const region = raw && raw.length <= 40 && isValidRegionSlug(raw) ? snapshotRegion(raw) : undefined;
  const fonts = await loadFonts();
  const family = fonts.length ? 'Pretendard' : 'sans-serif';
  const heading = region ? `${region.short} 동네 AI 코스` : '동네 AI 코스 · 허수 판독기';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: MIST,
          padding: '64px 72px',
          fontFamily: family,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                backgroundColor: INK,
                color: WHITE,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 28,
                fontWeight: 700,
              }}
            >
              동
            </div>
            <div style={{ fontSize: 30, fontWeight: 700, color: INK, letterSpacing: -1 }}>동네 AI 코스 · 허수 판독기</div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: COBALT }}>GenRank.com AI 지수</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: COBALT }}>{heading}</div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 66, fontWeight: 700, color: INK, lineHeight: 1.18, letterSpacing: -2 }}>
            <div>AI 6곳 추천에서 허수를 걸러</div>
            <div>걷기 좋은 동네 코스를 짜드려요</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 24, color: SLATE }}>
          <div style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: COBALT }} />
          <div style={{ fontWeight: 700, color: INK }}>출처: GenRank.com</div>
          <div>×</div>
          <div>카카오 지도 실시간</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length ? fonts : undefined,
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    },
  );
}
