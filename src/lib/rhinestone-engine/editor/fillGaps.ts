/**
 * Fill the gaps inside a selection of stones.
 *
 * Pure and deterministic, millimetres. A "gap" is a spot with room for one more stone that is surrounded by the selected stones (not open
 * space outside the shape): the nearest stone is at least 85% of `pitchMm` away (so a stone fits), and stones are found in at least five of six
 * directions around it within two pitches. New stones copy the size of the nearest selected stone, go deepest gap first, and never closer to
 * any stone (selected or not) than the collision floor, so the floor is never broken.
 */

import type { Point } from '../types/index';

export interface GapStone {
  id: string;
  center: Point;
  holeDiameterMm: number;
}

export interface FillGapsOptions {
  /** The distance between neighbouring stones in the selection (mm). Default: the median nearest-neighbour distance of the selection. */
  pitchMm?: number;
  /** Hard floor between two centres (mm). Default: the two hole diameters' average. */
  minCentreDistanceMm?: number;
  /** At most this many stones are added. Default 500. */
  maxAdded?: number;
  /** Start of the ids of the new stones. Default "gap". */
  idPrefix?: string;
}

export interface FillGapsResult<T extends GapStone> {
  stones: T[];
  added: T[];
  pitchMm: number;
}

const SECTORS = 6;
const REQUIRED_SECTORS = 5;
/** A spot is a gap when its nearest stone is at least this share of a pitch away (the grid of spots does not hit a hole's middle exactly). */
const GAP_SHARE = 0.85;

function medianNearest(points: readonly Point[]): number {
  if (points.length < 2) return 0;
  const nearest = points.map((p, i) => {
    let best = Infinity;
    for (let j = 0; j < points.length; j++) if (j !== i) best = Math.min(best, Math.hypot(p.x - points[j]!.x, p.y - points[j]!.y));
    return best;
  }).sort((a, b) => a - b);
  return nearest[Math.floor(nearest.length / 2)]!;
}

export function fillGapsInSelection<T extends GapStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  options: FillGapsOptions = {},
): FillGapsResult<T> {
  const selected = stones.filter((s) => selectedIds.has(s.id));
  const pitch = options.pitchMm ?? medianNearest(selected.map((s) => s.center));
  if (selected.length < 3 || !(pitch > 0)) return { stones: [...stones], added: [], pitchMm: pitch > 0 ? pitch : 0 };

  const maxAdded = options.maxAdded ?? 500;
  const prefix = options.idPrefix ?? 'gap';
  const floorOf = (a: GapStone, b: GapStone) => options.minCentreDistanceMm ?? (a.holeDiameterMm + b.holeDiameterMm) / 2;

  // candidate points on a fine grid over the selection's box
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of selected) {
    minX = Math.min(minX, s.center.x);
    maxX = Math.max(maxX, s.center.x);
    minY = Math.min(minY, s.center.y);
    maxY = Math.max(maxY, s.center.y);
  }
  // a few cells per pitch; a huge selection gets a coarser grid so the work stays bounded
  const spanX = maxX - minX + 2 * pitch;
  const spanY = maxY - minY + 2 * pitch;
  const step = Math.max(pitch / 6, Math.sqrt((spanX * spanY) / 120_000));
  const reach = pitch * 2;
  // The largest collision floor any pair can have: the given floor, or the biggest hole diameter (the mean of two diameters never exceeds it).
  // The hash cell is at least that wide, so the 3x3 neighbourhood always holds every stone that could be inside the floor.
  const largestFloor = options.minCentreDistanceMm ?? Math.max(0, ...stones.map((s) => s.holeDiameterMm));
  const cellSize = Math.max(reach, largestFloor);
  const all: T[] = [...stones];
  const taken = new Set(stones.map((s) => s.id));
  const added: T[] = [];

  // spatial hash: stones by cell of size `cellSize`, so a point only looks at its neighbours
  const cellOf = (v: number) => Math.floor(v / cellSize);
  const hash = new Map<string, number[]>();
  const addToHash = (index: number) => {
    const key = `${cellOf(all[index]!.center.x)},${cellOf(all[index]!.center.y)}`;
    const list = hash.get(key);
    if (list) list.push(index);
    else hash.set(key, [index]);
  };
  all.forEach((_, i) => addToHash(i));
  const near = (x: number, y: number, visit: (stone: T) => void) => {
    const cx = cellOf(x);
    const cy = cellOf(y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const list = hash.get(`${cx + dx},${cy + dy}`);
      if (list) for (const i of list) visit(all[i]!);
    }
  };

  // the depth of an enclosed gap at (x, y): the distance to the nearest stone; -1 when it is not a gap
  const evaluate = (x: number, y: number): number => {
    let nearest = Infinity;
    let hasSelected = false;
    const seen = new Array<boolean>(SECTORS).fill(false);
    near(x, y, (s) => {
      const d = Math.hypot(s.center.x - x, s.center.y - y);
      if (d < nearest) nearest = d;
      if (d <= reach && selectedIds.has(s.id)) {
        hasSelected = true;
        const angle = Math.atan2(s.center.y - y, s.center.x - x) + Math.PI;
        seen[Math.min(SECTORS - 1, Math.floor((angle / (2 * Math.PI)) * SECTORS))] = true;
      }
    });
    if (!hasSelected || nearest < pitch * GAP_SHARE) return -1;
    return seen.filter(Boolean).length >= REQUIRED_SECTORS ? nearest : -1;
  };

  // candidates once, deepest first; a stone added later only closes gaps, so each is looked at again when its turn comes
  const candidates: Array<{ x: number; y: number; depth: number }> = [];
  for (let y = minY - pitch; y <= maxY + pitch; y += step) {
    for (let x = minX - pitch; x <= maxX + pitch; x += step) {
      const depth = evaluate(x, y);
      if (depth > 0) candidates.push({ x, y, depth });
    }
  }
  candidates.sort((p, q) => q.depth - p.depth || p.y - q.y || p.x - q.x);

  for (const c of candidates) {
    if (added.length >= maxAdded) break;
    if (evaluate(c.x, c.y) <= 0) continue;
    let template: T | null = null;
    let td = Infinity;
    near(c.x, c.y, (s) => {
      if (!selectedIds.has(s.id)) return;
      const d = Math.hypot(s.center.x - c.x, s.center.y - c.y);
      if (d < td) { td = d; template = s; }
    });
    const base = template as T | null;
    if (!base) continue;
    const center = { x: Math.round(c.x * 1e4) / 1e4, y: Math.round(c.y * 1e4) / 1e4 };
    // the collision floor, against every stone
    let ok = true;
    near(center.x, center.y, (s) => {
      if (Math.hypot(s.center.x - center.x, s.center.y - center.y) < floorOf(s, base) - 1e-9) ok = false;
    });
    if (!ok) continue;
    let counter = added.length + 1;
    let id = `${prefix}-${counter}`;
    while (taken.has(id)) id = `${prefix}-${++counter}`;
    taken.add(id);
    const meta = (base as { metadata?: Record<string, unknown> }).metadata;
    const stone = { ...base, id, center, metadata: meta ? { ...meta } : undefined } as T;
    added.push(stone);
    all.push(stone);
    addToHash(all.length - 1);
  }
  return { stones: [...stones, ...added], added, pitchMm: pitch };
}
