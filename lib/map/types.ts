export type MapPin = {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  /** Course stop order (1-based). Null for a candidate shown on demand. */
  order: number | null;
  hype: boolean;
};

export type MapLeg = { lat: number; lng: number; minutes: number };

export type MapViewState = {
  pins: MapPin[];
  route: { lat: number; lng: number }[];
  legs: MapLeg[];
  anchor: { name: string; lat: number; lng: number } | null;
  selectedId: string | null;
  /** A selected candidate outside the course — drawn with its bubble, excluded from fitBounds. */
  focus?: MapPin | null;
};

export type MapHandle = {
  provider: 'kakao' | 'svg';
  update(state: MapViewState): void;
  fitTo(): void;
  zoomIn(): void;
  zoomOut(): void;
  destroy(): void;
};

export type MapProvider = {
  id: 'kakao' | 'svg';
  isAvailable(): boolean;
  mount(container: HTMLElement, state: MapViewState, onSelect: (id: string) => void): Promise<MapHandle>;
};
