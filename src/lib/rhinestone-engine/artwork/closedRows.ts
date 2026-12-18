import type { Oval } from '../svg/svgImport';
import type { PlacedShape } from './layers';
import { sampleField, type RegionField } from './regionField';
import type { PlacedStone } from './rowsLayout';
import { roundMm } from '../geometry/rounding';
import { measureRow } from '../quality/rowQuality';
import { minimumHoleGap } from '../quality/artworkQuality';

type Mark = { partId: string; rowId: string; ordinal: number; offsetMm: number; phase: number; locked: true };
export type RowStone = PlacedStone & { mark: Mark };
type Plan = { stones: RowStone[]; reason?: never } | { reason: string; stones?: never };

/** Tabulate arc length, then invert by binary search. Zero is the top in local coordinates. */
export function ovalCurve(oval: Oval, offset: number) {
  const { center, u, v } = oval;
  const a = Math.hypot(u.x, u.y), b = Math.hypot(v.x, v.y);
  const circle = Math.abs(a - b) < 1e-7;
  const at = (turn: number) => {
    const t = turn * 2 * Math.PI - Math.PI / 2;
    const c = Math.cos(t) * (1 + offset / a), s = Math.sin(t) * (1 + offset / b);
    return { x: center.x + u.x * c + v.x * s, y: center.y + u.y * c + v.y * s };
  };
  const n = 2048;
  const table = new Float64Array(n + 1);
  let prev = at(0);
  if (!circle) for (let i = 1; i <= n; i++) {
    const p = at(i / n);
    table[i] = table[i - 1]! + Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  const length = circle ? 2 * Math.PI * (a + offset) : table[n]!;
  const point = (fraction: number) => {
    if (circle) return at(fraction);
    const target = fraction * length;
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid]! < target) lo = mid;
      else hi = mid;
    }
    return at((lo + (target - table[lo]!) / (table[hi]! - table[lo]!)) / n);
  };
  return { point, length, circle };
}

/** Conservative pilot. Reject the entire candidate on interactions, unsupported geometry or any failed row. */
export function planClosedRows(shapes: readonly PlacedShape[], field: RegionField, hole: number, pitch: number, minimum: number): Plan {
  if (!shapes.length || shapes.length > 128) return { reason: 'part-count' };
  const stones: RowStone[] = [];
  const ids = new Set<string>();
  const bounds: Array<{ x: number; y: number; r: number }> = [];
  for (const shape of shapes) {
    const { oval, strokeWidthMm: band, sourceId: partId } = shape;
    if (!oval || !partId || !shape.stroke || shape.fill || shape.strokeOpacity < 0.5 || ids.has(partId)) return { reason: 'unsupported-shape' };
    ids.add(partId);
    const a = Math.hypot(oval.u.x, oval.u.y), b = Math.hypot(oval.v.x, oval.v.y);
    const { x, y } = oval.center;
    const radius = Math.max(a, b) + band / 2;
    if (bounds.some(p => Math.hypot(p.x - x, p.y - y) < radius + p.r + minimum - hole)) return { reason: 'interaction' };
    bounds.push({ x, y, r: radius });
    const rows = 1 + Math.floor((band - hole - 0.002) / minimum);
    if (rows < 1 || rows > 3 || Math.min(a, b) <= band / 2 || (rows > 1 && Math.abs(a - b) > 1e-7)) return { reason: 'band' };
    const spacing = rows > 1 ? Math.min(pitch, (band - hole - 0.002) / (rows - 1)) : 0;
    for (let row = 0; row < rows; row++) {
      const offset = ((rows - 1) / 2 - row) * spacing;
      const curve = ovalCurve(oval, offset);
      const ideal = curve.length / pitch;
      if (!Number.isFinite(ideal) || ideal < 3 || ideal > 2048 || stones.length + ideal > 6000) return { reason: 'row-size' };
      const sampleCount = Math.ceil(10 * ideal);
      const samples = Array.from({ length: sampleCount }, (_, i) => curve.point(i / sampleCount));
      const counts = [-1, 0, 1, 2].map(d => Math.floor(ideal) + d).filter(n => n >= 3);
      counts.sort((n, m) => Math.abs(curve.length / n - pitch) - Math.abs(curve.length / m - pitch));
      let accepted = false;
      search: for (const count of counts) {
        if (curve.circle && 2 * (a + offset) * Math.sin(Math.PI / count) < minimum) continue;
        for (const phase of [0, 0.5, 0.25, 0.75]) {
          const points = Array.from({ length: count }, (_, i) => {
            const p = curve.point((i + phase) / count);
            return { x: roundMm(p.x), y: roundMm(p.y) };
          });
          if (points.some(p => sampleField(field, p.x, p.y) < hole / 2 - 2 * field.cell)) continue;
          const q = measureRow(points, samples, pitch);
          if (q.cv > (curve.circle ? 0.01 : 0.08) || q.maxRatio > 1.25 || q.coverage < 0.98) continue;
          const candidate = points.map((p, ordinal): RowStone => ({
            ...p, row, kind: row ? 'row' : 'edge',
            mark: { partId, rowId: partId + '/' + row, ordinal, offsetMm: offset, phase, locked: true }
          }));
          if (minimumHoleGap([...stones, ...candidate].map(center => ({ center, holeDiameterMm: hole }))) < minimum - hole) continue;
          stones.push(...candidate);
          accepted = true;
          break search;
        }
      }
      if (!accepted) return { reason: 'row-check' };
    }
  }
  return { stones };
}
