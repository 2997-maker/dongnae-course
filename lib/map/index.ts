import { createKakaoProvider } from './kakaoProvider';
import { createSvgProvider } from './svgProvider';
import type { MapHandle, MapProvider, MapViewState } from './types';

export * from './types';

/** Registry of map providers. Add a new provider here to extend the map layer. */
export const MAP_PROVIDERS: Record<'kakao' | 'svg', () => MapProvider> = {
  kakao: () => createKakaoProvider(process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? ''),
  svg: createSvgProvider,
};

/** Ordered candidates: Kakao Maps JS SDK when a browser key exists, otherwise the vector fallback. */
export function mapProviderOrder(kakaoKey: string): MapProvider[] {
  const providers: MapProvider[] = [];
  if (kakaoKey) providers.push(createKakaoProvider(kakaoKey));
  providers.push(createSvgProvider());
  return providers;
}

/**
 * Mounts the first provider that succeeds (Kakao → SVG fallback), returning the live handle.
 * If the Kakao SDK fails to load (domain not registered, blocked, offline) the fallback map is used automatically.
 */
export async function mountWithFallback(
  container: HTMLElement,
  kakaoKey: string,
  state: MapViewState,
  onSelect: (id: string) => void,
): Promise<MapHandle> {
  const providers = mapProviderOrder(kakaoKey);
  let lastError: unknown = null;
  for (const provider of providers) {
    if (!provider.isAvailable()) continue;
    try {
      return await provider.mount(container, state, onSelect);
    } catch (error) {
      lastError = error;
      container.replaceChildren();
    }
  }
  throw lastError instanceof Error ? lastError : new Error('no map provider available');
}
