import type { Point } from '../types/index';
import { pointInPolygon } from '../fill/polygonFill';

// The point-in-polygon test is the one the fill already uses (even-odd, concave shapes allowed).
export { pointInPolygon };

/**
 * Small polygon helpers for garment zones. Pure, in millimetres, no side effects. A polygon is a list of corners in order (the closing side
 * from the last corner back to the first is implied); it may be concave.
 */

export interface CornerBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function polygonBounds(polygon: readonly Point[]): CornerBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** The area of a simple polygon (shoelace formula), always positive. */
export function polygonArea(polygon: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The distance from a point to the nearest side of the polygon, the same inside and outside. */
export function distanceToPolygonEdge(point: Point, polygon: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const d = distanceToSegment(point, polygon[i]!, polygon[(i + 1) % polygon.length]!);
    if (d < best) best = d;
  }
  return best;
}

/** A curved strip: the part between two circles of radius `inner` and `outer` around `centre`, from `startDeg` to `endDeg` (degrees, y down). */
export function arcBand(centre: Point, inner: number, outer: number, startDeg: number, endDeg: number, steps = 16): Point[] {
  const at = (radius: number, degrees: number): Point => ({
    x: centre.x + radius * Math.cos((degrees * Math.PI) / 180),
    y: centre.y + radius * Math.sin((degrees * Math.PI) / 180),
  });
  const count = Math.max(2, Math.round(steps));
  const out: Point[] = [];
  for (let i = 0; i <= count; i++) out.push(at(outer, startDeg + ((endDeg - startDeg) * i) / count));
  for (let i = count; i >= 0; i--) out.push(at(inner, startDeg + ((endDeg - startDeg) * i) / count));
  return out;
}
