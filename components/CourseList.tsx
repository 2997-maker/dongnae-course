'use client';

import { Fragment } from 'react';
import type { CourseResponse, Leg, Spot } from '@/lib/types';
import type { CourseView } from '@/lib/course/view';
import { resolveTier } from '@/lib/course/scoring';
import { placeSubtitle, spotMeta } from '@/lib/placeText';
import { kakaoRouteUrl } from '@/lib/links';
import PlaceCard from './PlaceCard';
import { IconWalk, IconX } from './Icons';

type Props = {
  course: CourseResponse;
  view: CourseView;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPlanIndex: (index: number) => void;
  onToggleCustom: (id: string) => void;
  onClearCustom: () => void;
  onConsensus: (value: boolean) => void;
};

function ConsensusToggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="consensus-row">
      <span className="cr-label">후보 범위</span>
      <div className="consensus-toggle" role="group" aria-label="후보 범위 선택">
        <button
          type="button"
          aria-pressed={!value}
          className={`ct-btn${!value ? ' on' : ''}`}
          onClick={() => onChange(false)}
        >
          전체 후보
        </button>
        <button
          type="button"
          aria-pressed={value}
          className={`ct-btn${value ? ' on' : ''}`}
          onClick={() => onChange(true)}
        >
          AI 공통만
        </button>
      </div>
    </div>
  );
}

function Timeline({
  stops, legs, anchor, selectedId, onSelect,
}: {
  stops: Spot[]; legs: Leg[]; anchor: CourseResponse['anchor']; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const stopById = new Map(stops.map((stop) => [stop.id, stop]));
  const anchorLeg = legs.find((leg) => leg.fromId === 'anchor');
  const legBetween = (fromId: string, toId: string) => legs.find((leg) => leg.fromId === fromId && leg.toId === toId);
  const firstStop = stops[0] ?? null;
  const firstRoute = firstStop ? kakaoRouteUrl(firstStop.name, firstStop.lat, firstStop.lng) : null;
  const routeLink = (stop: Spot | null) => {
    const href = stop ? kakaoRouteUrl(stop.name, stop.lat, stop.lng) : null;
    return href ? (
      <a
        className="tl-route"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${stop!.name} 카카오맵 길찾기`}
      >
        카카오맵 길찾기
      </a>
    ) : null;
  };

  return (
    <div className="tl">
      <div className="tl-row tl-start">
        <span className="tl-rail" aria-hidden="true">
          <span className="tl-origin" />
        </span>
        <div className="tl-start-body">
          <span className="tl-start-name">출발 · {anchor?.name ?? '동네 중심'}</span>
          {anchorLeg ? (
            <span className="tl-walk-min">
              <IconWalk size={13} /> 약 {Math.max(1, Math.round(anchorLeg.minutes))}분
            </span>
          ) : null}
          {firstRoute ? routeLink(firstStop) : null}
        </div>
      </div>
      {stops.map((stop, i) => {
        const previous = i > 0 ? stops[i - 1] : null;
        const leg = previous && stopById.has(previous.id) ? legBetween(previous.id, stop.id) : null;
        return (
          <Fragment key={stop.id}>
            {previous ? (
              <div className="tl-row tl-leg">
                <span className="tl-rail" aria-hidden="true" />
                <span className="tl-walk">
                  <IconWalk size={13} />
                  {leg ? `도보 약 ${Math.max(1, Math.round(leg.minutes))}분 · ${Math.round(leg.meters)}m` : '좌표 미확인'}
                  {leg ? routeLink(stop) : null}
                </span>
              </div>
            ) : null}
            <div className="tl-row tl-stop">
              <span className="tl-rail" aria-hidden="true">
                <span className="tl-num">{i + 1}</span>
              </span>
              <PlaceCard spot={stop} index={i + 1} selected={selectedId === stop.id} onSelect={onSelect} />
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

function Builder({
  view, onSelect, onToggleCustom, onClearCustom, onConsensus,
}: Pick<Props, 'onSelect' | 'onToggleCustom' | 'onClearCustom' | 'onConsensus'> & { view: CourseView }) {
  const added = new Set(view.customIds);
  return (
    <div className="builder">
      <div className="builder-bar" role="status" aria-live="polite">
        {view.customStops.length ? (
          <>
            <div className="bb-info">
              <b>담은 곳 {view.customStops.length}곳</b>
              <span className="bb-walk">
                도보 약 {Math.max(1, Math.round(view.customMinutes))}분 · {Math.round(view.customMeters)}m
              </span>
              <button type="button" className="bb-clear" onClick={onClearCustom}>초기화</button>
            </div>
            <div className="bb-route">
              {view.customStops.map((spot, index) => (
                <button
                  key={spot.id}
                  type="button"
                  className="bb-chip"
                  onClick={() => onToggleCustom(spot.id)}
                  aria-label={`${spot.name} 동선에서 빼기`}
                >
                  <i>{index + 1}</i>
                  <span>{spot.name}</span>
                  <IconX size={11} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="bb-empty">아래 후보에서 <b>+ 담기</b>를 누르면 동선과 도보 시간이 바로 계산돼요.</div>
        )}
      </div>

      {view.builder.length === 0 ? (
        <div className="state-card" role="status">
          <h3>AI 공통 추천만 보면 담을 후보가 없어요</h3>
          <p>전체 후보로 보면 취향·숨은 후보까지 다시 보여드려요.</p>
          <div className="state-actions">
            <button type="button" className="btn-ghost btn-small" onClick={() => onConsensus(false)}>전체 후보 보기</button>
          </div>
        </div>
      ) : view.builder.map(({ group, spots }) => (
        <section key={group} className="bg" aria-label={`${group} 후보`}>
          <h3 className="bg-title">
            {group}
            <span>{spots.length}</span>
          </h3>
          <div className="bg-list">
            {spots.map((spot) => {
              const tier = resolveTier(spot.trust);
              const meta = spotMeta(spot);
              const isAdded = added.has(spot.id);
              return (
                <div key={spot.id} className={`brow${isAdded ? ' added' : ''}`}>
                  <button type="button" className="brow-main" onClick={() => onSelect(spot.id)} aria-label={`${spot.name} 상세 보기`}>
                    <span className="br-name">{spot.name}</span>
                    <span className="br-sub">{placeSubtitle(spot)}</span>
                    <span className={`br-meta${tier === 'limited' ? ' warn' : ''}`}>
                      <i className={`tier-dot ${tier ?? 'kakao'}`} aria-hidden="true" />
                      {meta.text}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`brow-add${isAdded ? ' on' : ''}`}
                    aria-pressed={isAdded}
                    aria-label={`${spot.name} ${isAdded ? '담기 해제' : '담기'}`}
                    onClick={() => onToggleCustom(spot.id)}
                  >
                    {isAdded ? '담김' : '+ 담기'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function CourseList({
  course, view, selectedId, onSelect, onPlanIndex, onToggleCustom, onClearCustom, onConsensus,
}: Props) {
  if (view.tab === 'limited') {
    if (!view.limited.length) {
      return (
        <div className="warn-list">
          <div className="state-card" role="status">
            <h3>근거 부족 후보가 없어요</h3>
            <p>이 조합의 AI 후보들은 모두 지도에서 확인되거나 인용 출처를 갖고 있어요.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="warn-list">
        <p className="warn-intro">AI 추천 근거가 부족한 후보예요. 찾아서 일부러 떨어뜨리지 않고, 이유와 함께 보여드려요.</p>
        {view.limited.map((spot) => (
          <div className="tl-row tl-cand" key={spot.id}>
            <span className="tl-rail" aria-hidden="true">
              <span className="tl-cand-dot" />
            </span>
            <PlaceCard spot={spot} variant="limited" selected={selectedId === spot.id} onSelect={onSelect} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <ConsensusToggle value={view.consensusOnly} onChange={onConsensus} />
      {view.tab === 'plans' ? (
        <>
          {view.plans.length > 1 ? (
            <div className="plan-tabs" role="tablist" aria-label="추천 코스 플랜">
              {view.plans.map((plan, index) => (
                <button
                  key={plan.id}
                  type="button"
                  role="tab"
                  aria-selected={index === view.planIndex}
                  className={`plan-tab${index === view.planIndex ? ' on' : ''}`}
                  title={plan.subtitle}
                  onClick={() => onPlanIndex(index)}
                >
                  <b>{plan.title}</b>
                  <span>{plan.stops.length}곳 · {Math.max(1, Math.round(plan.totalWalkingMin))}분</span>
                </button>
              ))}
            </div>
          ) : null}
          {view.stops.length === 0 ? (
            <div className="state-card" role="status">
              <h3>AI 공통 추천만 보면 이 코스에는 보여드릴 곳이 없어요</h3>
              <p>전체 후보로 보면 취향·숨은 후보까지 다시 보여드려요.</p>
              <div className="state-actions">
                <button type="button" className="btn-ghost btn-small" onClick={() => onConsensus(false)}>전체 후보 보기</button>
              </div>
            </div>
          ) : (
            <Timeline
              stops={view.stops}
              legs={view.legs}
              anchor={course.anchor}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          )}
        </>
      ) : (
        <Builder
          view={view}
          onSelect={onSelect}
          onToggleCustom={onToggleCustom}
          onClearCustom={onClearCustom}
          onConsensus={onConsensus}
        />
      )}
    </>
  );
}
