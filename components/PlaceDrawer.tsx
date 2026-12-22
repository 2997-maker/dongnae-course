'use client';

import { Component, useCallback, useEffect, useRef, type ReactNode } from 'react';
import type { Spot } from '@/lib/types';
import { formatUpdatedAt } from '@/lib/format';
import { genrankEntityUrl, genrankLeafRegionUrl, kakaoRouteUrl } from '@/lib/links';
import { placeSubtitle } from '@/lib/placeText';
import { resolveTier } from '@/lib/course/scoring';
import { TierIcon, tierSentence, tierTitle } from './HypeBadge';
import AiMatrix, { WeeksSection } from './AiMatrix';
import { IconPin, IconShield, IconWarn, IconX } from './Icons';

class DrawerErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return <div className="drawer-error" role="alert">장소 상세를 표시하지 못했어요. 드로어를 닫고 다시 시도해 주세요.</div>;
    }
    return this.props.children;
  }
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function KakaoCard({ spot }: { spot: Spot }) {
  const kakao = spot.kakao;
  if (!kakao) return null;
  return (
    <div className="kakao-card">
      <span className="k-name">{kakao.name}</span>
      <span className="k-line">{kakao.category}</span>
      {kakao.roadAddress || kakao.address ? <span className="k-line">{kakao.roadAddress || kakao.address}{kakao.roadAddress && kakao.address && kakao.roadAddress !== kakao.address ? ` (지번 ${kakao.address})` : ''}</span> : null}
      {kakao.phone ? <span className="k-line">전화 {kakao.phone}</span> : null}
      {kakao.url ? (
        <a className="k-link" href={kakao.url} target="_blank" rel="noopener noreferrer">
          카카오맵에서 보기
          <IconPin size={13} />
        </a>
      ) : null}
    </div>
  );
}

export default function PlaceDrawer({ spot, onClose, regionSlug = null }: { spot: Spot | null; onClose: () => void; regionSlug?: string | null }) {
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<Element | null>(null);

  useEffect(() => {
    if (!spot) return;
    restoreRef.current = document.activeElement;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = drawerRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('hidden'));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = restoreRef.current;
      if (target instanceof HTMLElement && document.contains(target)) target.focus();
    };
  }, [spot, onClose]);

  const handleBackdrop = useCallback(() => onClose(), [onClose]);

  if (!spot) return null;

  const trust = spot.trust;
  const ai = spot.ai;
  const tier = resolveTier(trust);
  const limited = tier === 'limited';
  const sectorLabel = spot.sector === 'walk' ? '산책하기 좋은' : spot.sector === 'hobby' ? '취미 섹터' : '음식 섹터';
  const routeUrl = kakaoRouteUrl(spot.name, spot.lat, spot.lng);
  const unverifiedMap = !spot.kakao && trust?.mapStatus === 'unverified';

  return (
    <>
      <div className="drawer-backdrop on" onClick={handleBackdrop} aria-hidden="true" />
      <aside
        ref={drawerRef}
        className="drawer open"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="drawer-head">
          <div className={`d-cat${limited ? ' warn' : ''}`}>
            <i />
            {placeSubtitle(spot)}
          </div>
          <h2 className="d-name" id="drawer-title">{spot.name}</h2>
          {ai ? (
            <a
              className="d-genrank"
              href={genrankEntityUrl(ai.entityId)}
              target="_blank"
              rel="noopener noreferrer"
            >
              GenRank.com에서 이 장소의 AI 지수 보기
            </a>
          ) : null}
          {limited ? (
            <div className="d-alert">
              <IconWarn size={14} />
              <span>근거가 적어 방문 전에 한 번 더 확인해 보세요</span>
            </div>
          ) : null}
          <button ref={closeRef} type="button" className="close-btn" onClick={onClose} aria-label="상세 닫기">
            <IconX size={16} />
          </button>
        </div>

        <div className="drawer-scroll">
          <DrawerErrorBoundary>
            {ai ? (
              <>
                <AiMatrix ai={ai} regionSlug={regionSlug} />
                <WeeksSection ai={ai} />
                {trust && tier ? (
                  <div className="sec">
                    <div className="sec-title">
                      <span>추천 근거</span>
                      <span className={`sec-count${tier === 'limited' ? ' amber' : tier === 'common' ? ' green' : ''}`}>근거 {trust.trustScore}%</span>
                    </div>
                    <div className={`verdict${tier === 'limited' ? ' amber' : tier === 'hidden' ? ' neutral' : ''}`}>
                      <TierIcon tier={tier} />
                      <div>
                        <b>{tierTitle(tier)}</b>
                        {tierSentence(tier)}
                      </div>
                    </div>
                    {trust.reasons.length ? (
                      <ul className="signals" aria-label="감점 요인">
                        {trust.reasons.map((reason) => (
                          <li key={reason.code}>
                            <span><b>{reason.label}</b> · {reason.detail} <span className="sig-pts">(+{reason.points})</span></span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {trust.positives.length ? (
                      <ul className="signals pos" aria-label="긍정 근거">
                        {trust.positives.map((positive) => (
                          <li key={positive}><span>{positive}</span></li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                <div className="sec">
                  <div className="sec-title">
                    <span>카카오 실시간 확인</span>
                    <span className="sec-count">실시간 · 저장 안 함</span>
                  </div>
                  {spot.kakao ? (
                    <KakaoCard spot={spot} />
                  ) : unverifiedMap ? (
                    <div className="map-note">
                      <IconShield size={15} />
                      <div><b>지도 미검증</b><br />이번 요청에서는 지도 검증 예산이 닿지 않아 카카오 지도 확인을 하지 못했어요. 방문 전에 지도에서 한 번 확인해 보세요.</div>
                    </div>
                  ) : (
                    <div className="map-note">
                      <IconWarn size={15} />
                      <div><b>지도 미확인</b><br />카카오 실시간 검색에서 일치하는 장소를 찾지 못했어요. 이름이 다르거나 폐업했을 수 있어요.</div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="map-note">
                  <IconShield size={15} />
                  <div>
                    <b>{spot.localRealtime ? '이 동네 실시간' : sectorLabel + ' · 지도 실시간 확인'}</b><br />
                    이 장소는 GenRank AI 지수 대상이 아니며 카카오 로컬 실시간 정보만 표시해요.
                  </div>
                </div>
                <div className="sec">
                  <div className="sec-title">
                    <span>카카오 실시간 확인</span>
                    <span className="sec-count">실시간 · 저장 안 함</span>
                  </div>
                  {spot.kakao ? <KakaoCard spot={spot} /> : <div className="sec-sub">지도 실시간 정보가 없어요.</div>}
                </div>
              </>
            )}

            <div className="d-foot">
              {ai ? (
                <span>
                  <a
                    className="src-link"
                    href={genrankLeafRegionUrl(ai.leaf, regionSlug)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <b>출처: GenRank.com</b>
                  </a>{' '}
                  · 마지막 갱신 {formatUpdatedAt(ai.updatedAt)}
                </span>
              ) : null}
              {trust ? <span>{trust.disclaimer}</span> : null}
              <span>카카오 로컬 실시간 응답 · 어디에도 저장하지 않습니다.</span>
            </div>
          </DrawerErrorBoundary>
        </div>

        <div className="d-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>닫기</button>
          {spot.kakao?.url ? (
            <a className={routeUrl ? 'btn-ghost d-link' : 'btn-primary'} href={spot.kakao.url} target="_blank" rel="noopener noreferrer">
              <IconPin size={15} />
              카카오맵에서 보기
            </a>
          ) : null}
          {routeUrl ? (
            <a className="btn-primary" href={routeUrl} target="_blank" rel="noopener noreferrer">
              <IconPin size={15} />
              카카오맵 길찾기
            </a>
          ) : null}
        </div>
      </aside>
    </>
  );
}
