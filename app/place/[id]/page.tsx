import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import PlaceActions from '@/components/PlaceActions';
import { getDataset } from '@/lib/anboin/data';
import { formatMeters } from '@/lib/anboin/model';
import {
  buildPlaceJsonLd,
  buildPlaceMetadata,
  mapLinkForPlace,
  placeAiBadge,
  placeAiLine,
  placeGenrankEntityUrl,
  placeGenrankRegionUrl,
  placeKindLabel,
  placePath,
  placeRegionLabel,
  placeRegionSentence,
} from '@/lib/anboin/place';
import { getPlace, nearbyPlaces, representativePlaceIds } from '@/lib/anboin/places';
import { kakaoPlaceUrl } from '@/lib/links';
import { getSiteUrl, SITE_NAME, SITE_TAGLINE } from '@/lib/site';

/** 대표 가게는 빌드 때 SSG, 나머지 실제 가게 id 는 요청 시 SSR → 캐시. 없는 id 는 404. */
export function generateStaticParams() {
  return representativePlaceIds().map((id) => ({ id }));
}

type Params = Promise<{ id: string }>;
type Props = { params: Params };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const place = getPlace(id);
  if (!place) {
    return { title: '찾을 수 없는 가게', robots: { index: false, follow: false } };
  }
  return buildPlaceMetadata(place, getSiteUrl());
}

/** 가게별 개별 주소 `/place/[id]` — 가게명·업종·지역·측정 주·AI 언급 여부·개별 GenRank 원문 링크 */
export default async function PlacePage({ params }: Props) {
  const { id } = await params;
  const place = getPlace(id);
  if (!place) notFound();

  const siteUrl = getSiteUrl();
  const jsonLd = buildPlaceJsonLd(place, siteUrl);
  const nearby = nearbyPlaces(place, 6);
  const entityUrl = placeGenrankEntityUrl(place);
  const regionUrl = placeGenrankRegionUrl(place);
  const kindLabel = placeKindLabel(place.kind);
  const regionLabel = placeRegionLabel(place);
  const models = getDataset().meta.models;
  const mapHref = mapLinkForPlace(place);
  const areaHref = place.source === 'sample' && place.areaId ? `/${place.areaId}/${place.kind}` : null;

  return (
    <main className="pl-page" data-type={place.type} data-kind={place.kind}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="pl-top">
        <Link href="/" className="pl-brand">
          {SITE_NAME}
        </Link>
        <Link href="/" className="pl-top-link">
          지도로 돌아가기 <span aria-hidden="true">↗</span>
        </Link>
      </header>

      <article className="pl-card">
        <p className={`pl-badge ${place.type === 'ai' ? 'pl-badge-ink' : 'pl-badge-ember'}`}>{placeAiBadge(place)}</p>
        <h1 className="pl-name">{place.name}</h1>
        <p className="pl-meta">
          {place.cat || kindLabel} · {regionLabel} · {place.week}주 측정
        </p>
        <p className="pl-region">
          {placeRegionSentence(place)}
          {place.question ? ` · GenRank 질문 “${place.question}”` : ''}
        </p>

        <section className="pl-verdict" aria-label="AI 언급 여부">
          <p className="pl-verdict-line">{placeAiLine(place)}</p>
          {place.type === 'ai' ? (
            <p className="pl-verdict-sub">
              {place.nModels}개 모델 중 {place.models}곳이 이 가게를 불렀습니다
              {place.rank ? ` · 최고 ${place.rank}위` : ''}. 나머지 {Math.max(place.nModels - place.models, 0)}개 모델은 부르지
              않았습니다.
            </p>
          ) : (
            <p className="pl-verdict-sub">
              GenRank.com {place.week}주 {place.nModels}개 AI 모델이 이 가게를 한 번도 부르지 않았습니다.
              {place.nearest
                ? ` 가장 가까운 AI 언급 가게는 ${place.nearest.name} ${formatMeters(place.nearest.dist)}${
                    place.nearest.inRadius === false ? ' (반경 밖)' : ''
                  }.`
                : ''}
            </p>
          )}
          {place.areaStat && (
            <p className="pl-stat">
              {place.station ?? place.areaName} 반경 {place.areaStat.radiusM}m {kindLabel} {place.areaStat.total}곳 중 AI가 본 곳{' '}
              {place.areaStat.aiCount}곳 · 안개 너머 {place.areaStat.invisible}곳({place.areaStat.pct.toFixed(1)}%)
            </p>
          )}
        </section>

        <div className="pl-links">
          <Link className="pl-cta" href={mapHref}>
            지도에서 이 위치 보기 <span aria-hidden="true">→</span>
          </Link>
          <a className="pl-link" href={kakaoPlaceUrl(place.id)} target="_blank" rel="noopener noreferrer">
            카카오맵에서 보기 <span aria-hidden="true">↗</span>
          </a>
          {entityUrl && (
            <a className="pl-link pl-link-strong" href={entityUrl} target="_blank" rel="noopener noreferrer">
              GenRank 원문에서 보기 <span aria-hidden="true">↗</span>
            </a>
          )}
          {regionUrl && (
            <a className="pl-link" href={regionUrl} target="_blank" rel="noopener noreferrer">
              GenRank 지역 질문 원문 열기 <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>

        <PlaceActions
          place={{
            id: place.id,
            name: place.name,
            cat: place.cat,
            type: place.type,
            kind: place.kind,
            week: place.week,
            area: place.areaName,
            models: place.models,
            rank: place.rank,
            entityId: place.entityId,
            lat: place.lat,
            lng: place.lng,
          }}
        />
      </article>

      <section className="pl-info" aria-label="측정 정보">
        <h2>측정 정보</h2>
        <dl>
          <div>
            <dt>측정 주</dt>
            <dd>
              {place.week}주 ({place.weekStart} 시작)
            </dd>
          </div>
          <div>
            <dt>AI 언급</dt>
            <dd>{placeAiLine(place)}</dd>
          </div>
          <div>
            <dt>AI 모델</dt>
            <dd>
              {place.nModels}개 — {models.join(' · ')}
            </dd>
          </div>
          <div>
            <dt>분류</dt>
            <dd>
              {place.cat || kindLabel} ({kindLabel})
            </dd>
          </div>
          <div>
            <dt>지역</dt>
            <dd>{placeRegionSentence(place)}</dd>
          </div>
          <div>
            <dt>좌표</dt>
            <dd>
              {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
            </dd>
          </div>
          <div>
            <dt>출처</dt>
            <dd>GenRank.com API v2 · 카카오 로컬 · 카카오맵</dd>
          </div>
        </dl>
        <p className="pl-note">
          영업 상태(폐업 여부)는 반영하지 않습니다. AI 언급 수는 GenRank {place.week}주 지역 질문 답변 6개 모델 합집합
          기준이며, 이름·장소 id 매칭이 보수적이라 “안 보임” 비율은 약간 낮게 추정됩니다.
        </p>
      </section>

      {nearby.length > 0 && (
        <section className="pl-nearby" aria-label="같은 동네 다른 가게">
          <h2>
            {regionLabel} {kindLabel} — 같은 동네 다른 가게
          </h2>
          <ul>
            {nearby.map((p) => (
              <li key={p.id} data-type={p.type}>
                <Link href={placePath(p.id)} className="pl-nearby-link">
                  <span className="pl-nearby-name">{p.name}</span>
                  <span className="pl-nearby-meta">
                    {p.type === 'ai' ? `AI ${p.nModels}개 모델 중 ${p.models}곳 언급` : `AI ${p.nModels}개 모델 언급 0회 · 안개 너머`}
                    {p.cat ? ` · ${p.cat}` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="pl-foot">
        <p>
          {SITE_NAME} — {SITE_TAGLINE}
        </p>
        <p>
          <Link href="/">지도 열기</Link>
          {areaHref && (
            <>
              {' · '}
              <Link href={areaHref}>
                {place.areaName} {kindLabel} 통계
              </Link>
            </>
          )}
        </p>
      </footer>
    </main>
  );
}
