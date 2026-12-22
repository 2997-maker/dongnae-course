'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { mountWithFallback, type MapHandle, type MapPin, type MapViewState } from '@/lib/map';

type Props = {
  pins: MapPin[];
  route: { lat: number; lng: number }[];
  legs: { lat: number; lng: number; minutes: number }[];
  anchor: { name: string; lat: number; lng: number } | null;
  selectedId: string | null;
  focusPin?: MapPin | null;
  onSelect: (id: string) => void;
  onProviderChange?: (provider: 'kakao' | 'svg' | null) => void;
  /** Incremented when floating chrome (mobile bottom sheet) changes size — refits the course. */
  refitSignal?: number;
};

const SvgIcon = {
  plus: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
  ),
  minus: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
  ),
  fit: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4" /></svg>
  ),
};

function buildViewState(
  pins: MapPin[],
  route: { lat: number; lng: number }[],
  legs: { lat: number; lng: number; minutes: number }[],
  anchor: Props['anchor'],
  selectedId: string | null,
  focus: MapPin | null,
): MapViewState {
  return { pins, route, legs, anchor, selectedId, focus };
}

export default function MapCanvas({ pins, route, legs, anchor, selectedId, focusPin = null, onSelect, onProviderChange, refitSignal }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<MapHandle | null>(null);
  const onSelectRef = useRef(onSelect);
  const providerCallbackRef = useRef(onProviderChange);
  const seenRefitRef = useRef<number | null>(null);
  const [zoomVersion, setZoomVersion] = useState(0);

  // Refit the visible course when the mobile bottom sheet snaps to a new height.
  useEffect(() => {
    if (refitSignal === undefined) return;
    if (seenRefitRef.current === null || seenRefitRef.current === refitSignal) {
      seenRefitRef.current = refitSignal;
      return;
    }
    seenRefitRef.current = refitSignal;
    // Wait for the sheet's height transition (220ms) to settle before measuring the visible area.
    const timer = window.setTimeout(() => handleRef.current?.fitTo(), 280);
    return () => window.clearTimeout(timer);
  }, [refitSignal]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    providerCallbackRef.current = onProviderChange;
  }, [onProviderChange]);

  // Mount once. The provider is picked at mount time (Kakao SDK key or vector fallback).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let alive = true;
    const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? '';
    const initial = buildViewState(pins, route, legs, anchor, selectedId, focusPin);
    mountWithFallback(host, kakaoKey, initial, (id) => onSelectRef.current(id))
      .then((handle) => {
        if (!alive) {
          handle.destroy();
          return;
        }
        handleRef.current = handle;
        providerCallbackRef.current?.(handle.provider);
        setZoomVersion((value) => value + 1);
      })
      .catch(() => {
        providerCallbackRef.current?.(null);
      });
    return () => {
      alive = false;
      handleRef.current?.destroy();
      handleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once; state updates flow through update()
  }, []);

  useEffect(() => {
    handleRef.current?.update(buildViewState(pins, route, legs, anchor, selectedId, focusPin));
  }, [pins, route, legs, anchor, selectedId, focusPin, zoomVersion]);

  const control = useCallback((action: 'in' | 'out' | 'fit') => {
    const handle = handleRef.current;
    if (!handle) return;
    if (action === 'in') handle.zoomIn();
    else if (action === 'out') handle.zoomOut();
    else handle.fitTo();
  }, []);

  return (
    <div className="map-shell" aria-label="코스 지도">
      <div ref={hostRef} className="map-host" />
      <div className="map-ctrls" role="group" aria-label="지도 조작">
        <div className="zoom">
          <button type="button" onClick={() => control('in')} aria-label="확대">{SvgIcon.plus}</button>
          <button type="button" onClick={() => control('out')} aria-label="축소">{SvgIcon.minus}</button>
        </div>
        <button type="button" className="ctrl-btn round" onClick={() => control('fit')} aria-label="코스 전체 보기" title="코스 전체 보기">
          {SvgIcon.fit}
        </button>
      </div>
    </div>
  );
}
