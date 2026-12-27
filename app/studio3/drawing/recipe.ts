import type { Guard, Tool } from '@/src/lib/rhinestone-engine/studio3/drawing';
import type { Point } from '../project';

export type Drawing = {
  tool: Exclude<Tool, 'dot'>;
  points: Point[];
  original?: Point[];
  guards: Guard[];
  smoothing: number;
  bend: number;
  rows: number;
  flank: 1 | -1;
  edge: number;
  radius: number;
  heart: boolean;
  // Only a displaced mirror line is intrinsic to the drawing. A normal pair stays
  // linked to the garment midline and uses Studio's existing layer.pair property.
  axis?: number;
};

export function validDrawing(d: Drawing) {
  const num = (n: number, lo = -3000, hi = 3000) => Number.isFinite(n) && n >= lo && n <= hi;
  const point = (q: Point) => q && num(q.x) && num(q.y);
  return (
    d &&
    ['free', 'line', 'oval', 'arc', 'scatter', 'seam'].includes(d.tool) &&
    Array.isArray(d.points) &&
    d.points.length >= 1 &&
    d.points.length <= 12000 &&
    d.points.every(point) &&
    (d.original === undefined ||
      (Array.isArray(d.original) &&
        d.original.length >= 2 &&
        d.original.length <= 12000 &&
        d.original.every(point))) &&
    (d.tool !== 'seam' || d.points.length === 3) &&
    Array.isArray(d.guards) &&
    d.guards.length <= 1024 &&
    d.guards.every((q) => point(q) && num(q.r, 0.1, 100)) &&
    num(d.smoothing, 0, 100) &&
    num(d.bend, -100, 100) &&
    Number.isInteger(d.rows) &&
    num(d.rows, 1, 3) &&
    (d.flank === 1 || d.flank === -1) &&
    num(d.edge, 0, 50) &&
    num(d.radius, 1, 100) &&
    typeof d.heart === 'boolean' &&
    (d.axis === undefined || num(d.axis))
  );
}
