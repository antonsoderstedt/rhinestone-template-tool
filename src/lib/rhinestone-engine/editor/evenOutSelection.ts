/**
 * Even out the spacing of the selected stones only.
 *
 * Pure and deterministic, millimetres. Stones that are not selected stay exactly where they are and act as walls.
 * Selected stones closer to a neighbour than the aimed distance (`pitchMm`) are pushed apart, in rounds, until they have
 * room or have moved as far as they are allowed (`maxMoveMm`: stones stay near where the artwork put them, so a shape
 * does not drift out of its outline). The collision floor holds: no stone ends closer than `minCentreDistanceMm` to
 * another than it began, and a stone that cannot be moved without breaking the floor stays where it was.
 */

import type { Point } from '../types/index';

export interface EvenOutStone {
  id: string;
  center: Point;
  holeDiameterMm: number;
}

export interface EvenOutOptions {
  /** Aimed centre-to-centre distance (mm). Default: the median nearest-neighbour distance of the selection. */
  pitchMm?: number;
  /** Hard floor between two centres (mm). Default: the two hole diameters' average. */
  minCentreDistanceMm?: number;
  /** How far a stone may move in total (mm). Default 40% of the pitch. */
  maxMoveMm?: number;
  iterations?: number;
}

export interface EvenOutResult<T extends EvenOutStone> {
  stones: T[];
  /** How many stones moved. */
  moved: number;
  pitchMm: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function medianNearest(points: readonly Point[]): number {
  if (points.length < 2) return 0;
  const nearest = points.map((p, i) => {
    let best = Infinity;
    for (let j = 0; j < points.length; j++) if (j !== i) best = Math.min(best, dist(p, points[j]!));
    return best;
  }).sort((a, b) => a - b);
  return nearest[Math.floor(nearest.length / 2)]!;
}

export function evenOutSelection<T extends EvenOutStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  options: EvenOutOptions = {},
): EvenOutResult<T> {
  const selected = stones.filter((s) => selectedIds.has(s.id));
  const pitch = options.pitchMm ?? medianNearest(selected.map((s) => s.center));
  if (selected.length === 0 || !(pitch > 0)) return { stones: [...stones], moved: 0, pitchMm: pitch > 0 ? pitch : 0 };

  const maxMove = options.maxMoveMm ?? pitch * 0.4;
  const rounds = options.iterations ?? 30;
  const originals = stones.map((s) => ({ ...s.center }));
  const pos = stones.map((s) => ({ ...s.center }));
  const movable = stones.map((s) => selectedIds.has(s.id));
  const floorOf = (i: number, j: number) => options.minCentreDistanceMm ?? (stones[i]!.holeDiameterMm + stones[j]!.holeDiameterMm) / 2;

  for (let round = 0; round < rounds; round++) {
    const next = pos.map((p) => ({ ...p }));
    for (let i = 0; i < stones.length; i++) {
      if (!movable[i]) continue;
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < stones.length; j++) {
        if (i === j) continue;
        const d = dist(pos[i]!, pos[j]!);
        if (d >= pitch || d === 0) continue;
        // push away from the neighbour, half the missing distance (the neighbour moves the other half if it is selected)
        const share = movable[j] ? 0.5 : 1;
        const push = ((pitch - d) * share) * 0.5;
        fx += ((pos[i]!.x - pos[j]!.x) / d) * push;
        fy += ((pos[i]!.y - pos[j]!.y) / d) * push;
      }
      let nx = pos[i]!.x + fx;
      let ny = pos[i]!.y + fy;
      // stay near home
      const home = originals[i]!;
      const away = Math.hypot(nx - home.x, ny - home.y);
      if (away > maxMove) {
        nx = home.x + ((nx - home.x) / away) * maxMove;
        ny = home.y + ((ny - home.y) / away) * maxMove;
      }
      next[i] = { x: nx, y: ny };
    }
    for (let i = 0; i < pos.length; i++) pos[i] = next[i]!;
  }

  // the floor: a stone that ended too close to another (closer than the pair was to begin with, or the floor) goes home
  for (let pass = 0; pass < 4; pass++) {
    let reverted = false;
    for (let i = 0; i < stones.length; i++) {
      if (!movable[i]) continue;
      if (pos[i]!.x === originals[i]!.x && pos[i]!.y === originals[i]!.y) continue;
      for (let j = 0; j < stones.length; j++) {
        if (i === j) continue;
        const floor = floorOf(i, j);
        const now = dist(pos[i]!, pos[j]!);
        const before = dist(originals[i]!, originals[j]!);
        if (now < Math.min(floor, before) - 1e-9) {
          pos[i] = { ...originals[i]! };
          reverted = true;
          break;
        }
      }
    }
    if (!reverted) break;
  }

  let moved = 0;
  const out = stones.map((s, i) => {
    const x = Math.round(pos[i]!.x * 1e4) / 1e4;
    const y = Math.round(pos[i]!.y * 1e4) / 1e4;
    if (!movable[i] || (x === s.center.x && y === s.center.y)) return s;
    moved += 1;
    return { ...s, center: { x, y } };
  });
  return { stones: out, moved, pitchMm: pitch };
}
