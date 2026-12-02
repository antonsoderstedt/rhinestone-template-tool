/**
 * Straighten the rows of a selection.
 *
 * Pure and deterministic, millimetres. The selected stones are grouped into rows by their height: a stone belongs to the row above it when it is no
 * more than `rowToleranceMm` lower than that row's last stone. Every stone of a row is then moved to the row's average height, so a row that was a
 * little wavy becomes straight. Only the height changes, so the spacing along a row is kept. Stones that are not selected stay where they are. The
 * collision floor holds: a stone whose move would bring it closer to another stone than the floor (or than it was) stays where it was.
 */

import type { Point } from '../types/index';

export interface SnapRowStone {
  id: string;
  center: Point;
  holeDiameterMm: number;
}

export interface SnapToRowsOptions {
  /** How far apart two stones may be in height and still count as one row (mm). Default: 35% of the median nearest-neighbour distance. */
  rowToleranceMm?: number;
  /** Hard floor between two centres (mm). Default: the two hole diameters' average. */
  minCentreDistanceMm?: number;
}

export interface SnapToRowsResult<T extends SnapRowStone> {
  stones: T[];
  /** How many stones moved. */
  moved: number;
  /** How many rows the selection was read as. */
  rows: number;
  rowToleranceMm: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (value: number) => Math.round(value * 1e4) / 1e4 + 0;

function medianNearest(points: readonly Point[]): number {
  if (points.length < 2) return 0;
  const nearest = points
    .map((p, i) => {
      let best = Infinity;
      for (let j = 0; j < points.length; j++) if (j !== i) best = Math.min(best, dist(p, points[j]!));
      return best;
    })
    .sort((a, b) => a - b);
  return nearest[Math.floor(nearest.length / 2)]!;
}

export function snapSelectionToRows<T extends SnapRowStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  options: SnapToRowsOptions = {},
): SnapToRowsResult<T> {
  const selectedIndexes = stones.map((s, i) => (selectedIds.has(s.id) ? i : -1)).filter((i) => i >= 0);
  const tolerance = options.rowToleranceMm ?? medianNearest(selectedIndexes.map((i) => stones[i]!.center)) * 0.35;
  if (selectedIndexes.length < 2 || !(tolerance > 0)) return { stones: [...stones], moved: 0, rows: selectedIndexes.length, rowToleranceMm: tolerance > 0 ? tolerance : 0 };

  // rows: sorted by height, a new row starts when the next stone is further than the tolerance below the previous one
  const byHeight = [...selectedIndexes].sort((a, b) => stones[a]!.center.y - stones[b]!.center.y || stones[a]!.center.x - stones[b]!.center.x || a - b);
  const rows: number[][] = [];
  for (const index of byHeight) {
    const row = rows[rows.length - 1];
    if (row && stones[index]!.center.y - stones[row[row.length - 1]!]!.center.y <= tolerance) row.push(index);
    else rows.push([index]);
  }

  const floorOf = (i: number, j: number) => options.minCentreDistanceMm ?? (stones[i]!.holeDiameterMm + stones[j]!.holeDiameterMm) / 2;
  const target = new Map<number, number>();
  for (const row of rows) {
    const y = row.reduce((sum, i) => sum + stones[i]!.center.y, 0) / row.length;
    for (const i of row) target.set(i, y);
  }

  const next = stones.map((s) => ({ ...s.center }));
  for (const [i, y] of target) next[i] = { x: stones[i]!.center.x, y };

  // the floor: a moved stone that ended closer to another stone than the floor (or than the pair was) stays where it was
  for (let pass = 0; pass < 4; pass++) {
    let reverted = false;
    for (const [i] of target) {
      if (next[i]!.y === stones[i]!.center.y) continue;
      for (let j = 0; j < stones.length; j++) {
        if (i === j) continue;
        const now = dist(next[i]!, next[j]!);
        const before = dist(stones[i]!.center, stones[j]!.center);
        if (now < Math.min(floorOf(i, j), before) - 1e-9) {
          next[i] = { ...stones[i]!.center };
          reverted = true;
          break;
        }
      }
    }
    if (!reverted) break;
  }

  let moved = 0;
  const out = stones.map((s, i) => {
    if (!target.has(i)) return s;
    const y = round(next[i]!.y);
    if (y === s.center.y) return s;
    moved += 1;
    return { ...s, center: { x: s.center.x, y } };
  });
  return { stones: out, moved, rows: rows.length, rowToleranceMm: tolerance };
}
