/* 카카오맵 JavaScript SDK 로더 (클라이언트 전용). 키가 없거나 실패하면 호출부가 간이 지도로 대체한다. */

export type KakaoLatLng = { getLat(): number; getLng(): number; getX?(): number };
export type KakaoPoint = { x: number; y: number };
export type KakaoBounds = { getSouthWest(): KakaoLatLng; getNorthEast(): KakaoLatLng };
export type KakaoMap = {
  setCenter(latlng: KakaoLatLng): void;
  getCenter(): KakaoLatLng;
  getBounds(): KakaoBounds;
  setBounds(bounds: unknown, paddingTop?: number, paddingRight?: number, paddingBottom?: number, paddingLeft?: number): void;
  setLevel(level: number): void;
  getLevel(): number;
  getProjection(): { pointFromCoords(latlng: KakaoLatLng): KakaoPoint };
  panBy(x: number, y: number): void;
};

export type KakaoMapsSdk = {
  load(callback: () => void): void;
  Map: new (
    el: HTMLElement,
    options: { center: KakaoLatLng; level: number; draggable?: boolean; scrollwheel?: boolean },
  ) => KakaoMap;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  LatLngBounds: new () => { extend(latlng: KakaoLatLng): void; getSouthWest(): KakaoLatLng; getNorthEast(): KakaoLatLng };
  event: { addListener(target: unknown, type: string, handler: () => void): void };
};

declare global {
  interface Window {
    kakao?: { maps: KakaoMapsSdk };
  }
}

let sdkPromise: Promise<void> | null = null;

export function loadKakaoSdk(appKey: string): Promise<void> {
  if (typeof window === 'undefined' || !appKey) return Promise.reject(new Error('kakao sdk unavailable'));
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      if (error) {
        sdkPromise = null;
        reject(error);
      } else {
        resolve();
      }
    };
    const start = () => {
      try {
        window.kakao!.maps.load(() => finish());
      } catch (error) {
        finish(error instanceof Error ? error : new Error('kakao sdk load error'));
      }
    };
    if (window.kakao?.maps) {
      start();
      return;
    }
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
    script.async = true;
    const timer = window.setTimeout(() => finish(new Error('kakao sdk timeout')), 8000);
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.kakao?.maps) start();
      else finish(new Error('kakao sdk missing after load'));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      finish(new Error('kakao sdk network error'));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

export function resetKakaoSdkForTests() {
  sdkPromise = null;
}
