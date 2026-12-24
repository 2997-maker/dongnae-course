import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { getKindData, isAreaId, isKind } from '@/lib/anboin/data';
import { placeKindLabel, placeRegionLabel, type PlaceRecord } from '@/lib/anboin/place';
import { getPlace } from '@/lib/anboin/places';
import { SITE_NAME, SITE_TAGLINE } from '@/lib/site';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAPER = '#F1EEE7';
const INK = '#161616';
const EMBER = '#DE3F1A';

type LoadedFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: 'normal' };
let fontsPromise: Promise<LoadedFont[]> | null = null;

async function loadFonts(): Promise<LoadedFont[]> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const dir = path.join(process.cwd(), 'app', 'api', 'og', 'fonts');
      const load = async (file: string) => {
        try {
          const buf = await readFile(path.join(dir, file));
          return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
        } catch {
          return null;
        }
      };
      const [bold, regular] = await Promise.all([
        load('Pretendard-Bold.otf'),
        load('Pretendard-Regular.otf'),
      ]);
      const fonts: LoadedFont[] = [];
      if (bold) fonts.push({ name: 'Pretendard', data: bold, weight: 700, style: 'normal' });
      if (regular) fonts.push({ name: 'Pretendard', data: regular, weight: 400, style: 'normal' });
      return fonts;
    })();
  }
  return fontsPromise;
}

/** 가게 개별 페이지(/place/[id]) 공유 카드 — 가게명 · AI 언급 여부 · 측정 주 */
function renderPlaceOg(place: PlaceRecord, fonts: LoadedFont[]): ImageResponse {
  const family = fonts.length ? 'Pretendard, sans-serif' : 'sans-serif';
  const isAi = place.type === 'ai';
  const kindLabel = placeKindLabel(place.kind);
  const region = placeRegionLabel(place);
  const badge = isAi
    ? `AI가 본 곳 · ${place.nModels}개 모델 중 ${place.models}곳 언급${place.rank ? ` · 최고 ${place.rank}위` : ''}`
    : `안개 너머 · AI ${place.nModels}개 모델 언급 0회`;
  const big = isAi ? String(place.models) : '0';
  const bigUnit = isAi ? `/${place.nModels}` : '회';
  const bigCaption = isAi ? '개 모델이 이름을 부른 가게' : '언급 — 안개 너머 가게';
  const nameSize = place.name.length > 16 ? 52 : place.name.length > 10 ? 64 : 80;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: PAPER,
          color: INK,
          fontFamily: family,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', width: 730, padding: '54px 26px 50px 60px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 56, fontWeight: 700, letterSpacing: '-0.02em' }}>{SITE_NAME}</div>
            <div style={{ display: 'flex', fontSize: 24, marginTop: 10, color: 'rgba(22,22,22,0.72)' }}>{SITE_TAGLINE}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 26, fontWeight: 700, color: isAi ? INK : EMBER }}>{badge}</div>
            <div style={{ display: 'flex', fontSize: nameSize, fontWeight: 700, lineHeight: 1.15, marginTop: 12, letterSpacing: '-0.02em' }}>
              {place.name}
            </div>
            <div style={{ display: 'flex', fontSize: 26, marginTop: 14, color: 'rgba(22,22,22,0.72)' }}>
              {`${place.cat || kindLabel} · ${region} · ${place.week}주 측정`}
            </div>
          </div>
          <div style={{ display: 'flex', fontSize: 21, color: 'rgba(22,22,22,0.6)' }}>
            {`출처: GenRank.com ${place.week}주 · genrank.com/ko-kr/e/…`}
          </div>
        </div>
        <div style={{ position: 'relative', display: 'flex', flex: 1, overflow: 'hidden', backgroundColor: '#E7E3D8' }}>
          {Array.from({ length: 26 }, (_, i) => (
            <div
              key={`e${i}`}
              style={{
                position: 'absolute',
                left: 20 + ((i * 67) % 380),
                top: 40 + ((i * 131) % 540),
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: EMBER,
                opacity: 0.4,
              }}
            />
          ))}
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: isAi ? 190 : 40, display: 'flex', backgroundColor: PAPER, borderRight: `4px solid ${INK}` }} />
          <div style={{ position: 'absolute', right: 26, top: 170, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', color: INK }}>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <span style={{ fontSize: 150, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.04em' }}>{big}</span>
              <span style={{ fontSize: 44, fontWeight: 700, marginLeft: 6, marginBottom: 12 }}>{bigUnit}</span>
            </div>
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, marginTop: 8 }}>{bigCaption}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts },
  );
}

/** 1200×630 공유 카드 — 종이·먹·주홍, 커튼 대비. `?area=seongsu&kind=cafe` 로 동네별 맞춤. */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const fonts = await loadFonts();
  const placeId = url.searchParams.get('place');
  if (placeId) {
    const place = getPlace(placeId);
    if (place) return renderPlaceOg(place, fonts);
  }
  const areaParam = url.searchParams.get('area') ?? 'seongsu';
  const kindParam = url.searchParams.get('kind') ?? 'cafe';
  const areaId = isAreaId(areaParam) ? areaParam : 'seongsu';
  const kind = isKind(kindParam) ? kindParam : 'cafe';
  const found = getKindData(areaId, kind);
  const family = fonts.length ? 'Pretendard, sans-serif' : 'sans-serif';

  const area = found?.area;
  const k = found?.kind;
  const pct = k ? k.pct.toFixed(1) : '92.7';
  const line = area && k ? `${area.station} 800m ${k.label} ${k.total}곳 중` : '동네 가게 대부분은';

  // 장식용 핀 (실제 핀 좌표가 아닌 카드 배경 패턴)
  const inkDots = [
    [640, 150], [760, 230], [890, 130], [980, 360], [700, 430],
  ];
  const emberDots = Array.from({ length: 46 }, (_, i) => {
    const x = 700 + ((i * 97) % 430);
    const y = 90 + ((i * 151) % 440);
    return [x, y];
  });

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: PAPER,
          color: INK,
          fontFamily: family,
          position: 'relative',
        }}
      >
        {/* 왼쪽: 글 */}
        <div style={{ display: 'flex', flexDirection: 'column', width: 720, padding: '56px 24px 52px 64px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, letterSpacing: '-0.02em' }}>{SITE_NAME}</div>
            <div style={{ display: 'flex', fontSize: 26, marginTop: 14, color: 'rgba(22,22,22,0.72)' }}>{SITE_TAGLINE}</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <span style={{ fontSize: 168, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1 }}>{pct}</span>
              <span style={{ fontSize: 44, fontWeight: 700, marginLeft: 10, marginBottom: 16 }}>%</span>
            </div>
            <div style={{ display: 'flex', fontSize: 38, fontWeight: 700, marginTop: 8 }}>안 보임</div>
            <div style={{ display: 'flex', fontSize: 26, marginTop: 12, color: 'rgba(22,22,22,0.72)' }}>{line}</div>
          </div>

          <div style={{ display: 'flex', fontSize: 22, color: 'rgba(22,22,22,0.6)' }}>
            {k && area
              ? `AI가 본 곳 ${k.aiCount}곳 · 안개 너머 ${k.invisible}곳 · 출처: GenRank.com 2026-51주`
              : '출처: GenRank.com 2026-51주'}
          </div>
        </div>

        {/* 오른쪽: 커튼 대비 (왼쪽=AI가 본 곳, 오른쪽=안개 너머) */}
        <div style={{ position: 'relative', display: 'flex', flex: 1, overflow: 'hidden', backgroundColor: '#E7E3D8' }}>
          {emberDots.map(([x, y], i) => (
            <div
              key={`e${i}`}
              style={{
                position: 'absolute',
                left: x - 620,
                top: y,
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: EMBER,
                opacity: 0.5,
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: 190,
              display: 'flex',
              backgroundColor: PAPER,
              borderRight: `4px solid ${INK}`,
            }}
          />
          {inkDots.map(([x, y], i) => (
            <div
              key={`i${i}`}
              style={{
                position: 'absolute',
                left: x - 650,
                top: y,
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: INK,
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              left: 78,
              top: 290,
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: PAPER,
              border: `4px solid ${INK}`,
            }}
          />
          <div style={{ position: 'absolute', right: 28, top: 28, display: 'flex', fontSize: 22, fontWeight: 700, color: INK }}>
            안개 너머 {k ? k.invisible : 294}곳
          </div>
          <div style={{ position: 'absolute', left: 24, top: 28, display: 'flex', fontSize: 22, fontWeight: 700, color: INK }}>
            AI가 본 {k ? k.aiCount : 23}곳
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts,
    },
  );
}
