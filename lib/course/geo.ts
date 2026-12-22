import type { Leg } from '@/lib/types';

type Coordinates = { lat: number; lng: number };
type RoutePoint = { id: string; lat: number | null; lng: number | null };

export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const radians = Math.PI / 180;
  const sinLat = Math.sin((b.lat - a.lat) * radians / 2);
  const sinLng = Math.sin((b.lng - a.lng) * radians / 2);
  const square = sinLat ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * sinLng ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, square)));
}

export const walkingMinutes = (meters: number) => meters * 1.25 / 75;

export function bestRoute(anchor: Coordinates | null, points: RoutePoint[], category?: (index: number) => string) {
  const hasCoords = (index: number) => points[index].lat !== null && points[index].lng !== null &&
    Number.isFinite(points[index].lat) && Number.isFinite(points[index].lng);
  const located = points.flatMap((_, index) => hasCoords(index) ? [index] : []);
  const unlocated = points.map((_, index) => index).filter((index) => !located.includes(index));
  const coordinates = (index: number) => ({ lat: points[index].lat!, lng: points[index].lng! });
  const distance = (from: number, to: number) => {
    if (!hasCoords(to)) return 0;
    return from === -1
      ? anchor ? haversineMeters(anchor, coordinates(to)) : 0
      : haversineMeters(coordinates(from), coordinates(to));
  };
  const length = (order: number[]) => order.reduce((sum, index, i) => sum + distance(order[i - 1] ?? -1, index), 0);
  const repeats = (order: number[]) => {
    const full = [...order, ...unlocated];
    return category ? full.reduce((count, point, index) =>
      count + Number(index > 0 && category(point) === category(full[index - 1])), 0) : 0;
  };
  const better = (a: number[], b: number[]) => repeats(a) < repeats(b) ||
    (repeats(a) === repeats(b) && length(a) < length(b) - 1e-8);

  let order = located;
  if (located.length <= 5) {
    const visit = (prefix: number[], remaining: number[]) => {
      if (!remaining.length && better(prefix, order)) order = prefix;
      for (const next of remaining) visit([...prefix, next], remaining.filter((index) => index !== next));
    };
    visit([], located);
  } else {
    const remaining = new Set(located);
    order = [];
    while (remaining.size) {
      const previous = order.at(-1) ?? -1;
      let nearest = remaining.values().next().value!;
      for (const candidate of remaining) {
        if (distance(previous, candidate) < distance(previous, nearest)) nearest = candidate;
      }
      remaining.delete(nearest);
      order.push(nearest);
    }
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < order.length - 1; i++) {
        for (let j = i + 1; j < order.length; j++) {
          const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
          if (better(candidate, order)) {
            order = candidate;
            improved = true;
          }
        }
      }
    }
  }

  const legs: Leg[] = order.flatMap((index, i) => {
    if (i === 0 && !anchor) return [];
    const previous = order[i - 1] ?? -1;
    // A coord-less stop has no walking leg (shown as '좌표 미확인' in the timeline).
    if (!hasCoords(index) || (previous !== -1 && !hasCoords(previous))) return [];
    const meters = distance(previous, index);
    return [{ fromId: previous === -1 ? 'anchor' : points[previous].id, toId: points[index].id, meters, minutes: walkingMinutes(meters) }];
  });
  return {
    order: [...order, ...unlocated], legs,
    totalMeters: legs.reduce((sum, leg) => sum + leg.meters, 0),
    totalMinutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
  };
}
