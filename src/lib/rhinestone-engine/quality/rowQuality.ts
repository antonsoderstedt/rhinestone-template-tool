import type { RegionField } from '../artwork/regionField';
import type { PolylinePoint as Point } from '../path/polyline';
import { StoneIndex, type QualityStone } from './artworkQuality';

/** Inputs are in row order. The intended samples must be independent of the actual placement. */
export function measureRow(points: readonly Point[], samples: readonly Point[], pitch: number, closed = true) {
  const steps: number[] = [];
  for (let i = 1; i < points.length + Number(closed && points.length > 1); i++) {
    const a = points[i - 1]!, b = points[i % points.length]!;
    steps.push(Math.hypot(a.x - b.x, a.y - b.y));
  }
  const mean = steps.reduce((s, d) => s + d, 0) / steps.length;
  const cv = mean > 0 ? Math.sqrt(steps.reduce((s, d) => s + (d - mean) ** 2, 0) / steps.length) / mean : Infinity;
  const index = new StoneIndex(points, pitch);
  const reach = 0.65 * pitch;
  const covered = samples.filter(p => index.nearest(p.x, p.y, reach) <= reach).length;
  return {
    cv, maxRatio: steps.reduce((m, d) => Math.max(m, d), 0) / pitch,
    coverage: samples.length ? covered / samples.length : 0, seamMm: closed ? steps.at(-1) : undefined
  };
}

/** A marked opening is a disk which must stay completely free, including the edges of holes. */
export function openingClear(center: Point, radius: number, stones: readonly QualityStone[]) {
  return stones.every(s => Math.hypot(center.x - s.center.x, center.y - s.center.y) >= radius + s.holeDiameterMm / 2);
}


/** Connected boundary pixels on one visible layer. Very narrow bands may have touching boundaries. */
export function contourCoverage(field: RegionField, stones: readonly QualityStone[], pitch: number) {
  const { mask, cols, rows, originX, originY, cell } = field;
  const edge = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] && (i % cols === 0 || i % cols === cols - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - cols] || !mask[i + cols])) edge[i] = 1;
  }
  const index = new StoneIndex(stones.map(s => s.center), pitch);
  const results = [];
  for (let i = 0; i < edge.length; i++) {
    if (!edge[i]) continue;
    const queue = [i];
    edge[i] = 0;
    let hits = 0;
    for (const k of queue) {
      const col = k % cols, row = Math.floor(k / cols);
      if (index.nearest(originX + (col + 0.5) * cell, originY + (row + 0.5) * cell, pitch * 1.5) <= pitch * 1.5) hits++;
      for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y++) {
        for (let x = Math.max(0, col - 1); x <= Math.min(cols - 1, col + 1); x++) {
          const j = y * cols + x;
          if (edge[j]) { edge[j] = 0; queue.push(j); }
        }
      }
    }
    results.push({ firstCell: i, samples: queue.length, coverage: hits / queue.length });
  }
  return results;
}
