import type { Point } from '../types';

// In each drawing a strand is an open line of centres. Its implied closing edge
// only applies to fill, e.g. half a heart has no seam down the middle.
export interface Strand {
  points: Point[];
  region?: 'solid' | 'void';
  accent?: boolean;
  fine?: boolean;
}

type XY = [number, number];
type Cubic = [number, number, number, number, number, number];

export function curve([x, y]: XY, ...segments: (XY | Cubic)[]): Point[] {
  const points = [{ x, y }];
  for (const segment of segments) {
    if (segment.length === 2) {
      points.push({ x: segment[0], y: segment[1] });
      continue;
    }
    const p = points[points.length - 1];
    const [a, b, c, d, e, f] = segment;
    for (let j = 1; j <= 32; j++) {
      const t = j / 32,
        s = 1 - t;
      points.push({
        x: p.x * s ** 3 + 3 * a * t * s * s + 3 * c * t * t * s + e * t ** 3,
        y: p.y * s ** 3 + 3 * b * t * s * s + 3 * d * t * t * s + f * t ** 3,
      });
    }
  }
  return points;
}

export function ellipse(x: number, y: number, rx: number, ry = rx, from = 0, end = 2 * Math.PI) {
  return Array.from({ length: 81 }, (_, i) => {
    const a = from + (i * (end - from)) / 80;
    return { x: x + rx * Math.sin(a), y: y - ry * Math.cos(a) };
  });
}

export function star(x: number, y: number, radius: number, spikes: number, waist: number) {
  return Array.from({ length: 2 * spikes + 1 }, (_, i) => {
    const a = (i * Math.PI) / spikes,
      r = i % 2 ? radius * waist : radius;
    return { x: x + r * Math.sin(a), y: y - r * Math.cos(a) };
  });
}

export function heart(x: number, y: number, r: number) {
  return curve(
    [x, y - 0.38 * r],
    [x + 0.59 * r, y - 1.42 * r, x + 1.6 * r, y - 0.38 * r, x + 0.67 * r, y + 0.36 * r],
    [x, y + 0.98 * r],
    [x - 0.67 * r, y + 0.36 * r],
    [x - 1.6 * r, y - 0.38 * r, x - 0.59 * r, y - 1.42 * r, x, y - 0.38 * r]
  );
}

export function transform(points: Point[], x: number, y: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return points.map((p) => ({ x: x + c * p.x - s * p.y, y: y + s * p.x + c * p.y }));
}
