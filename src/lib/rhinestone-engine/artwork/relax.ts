/**
 * Evens out the stones of a solid fill (ADR 0073).
 *
 * The edge rows follow the outline and stay where they are. The stones inside them are pushed apart, like discs that cannot overlap, until
 * every one has about the same room: that gives the even, honeycomb-like fill of a commercial template, with no seam where rows from two
 * sides of a band meet and no ragged line where a straight lattice runs into the curved rows. Holes that remain are filled, and a stone that
 * is crowded is dropped.
 *
 * Pure and deterministic (every stone is moved from the positions of the last round, in array order; no random numbers).
 */

import { sampleField, type RegionField } from './regionField';
import type { PlacedStone } from './rowsLayout';

/** How much further than the pitch the stones push each other apart (the room that is left over is shared out). */
const SPREAD = 1.1;
/** How strongly the stones are pulled towards a honeycomb, compared with being pushed apart (ADR 0073, third round). */
const SNAP_WEIGHT = 0.5;

export interface RelaxOptions {
  /** Keep every contour and band anchor fixed in the component pilot. */
  lockBoundary?: boolean;
  /** The centre-to-centre distance the fill aims for (mm). */
  pitchMm: number;
  /** Hard floor: no two stones closer than this (mm). */
  minCentreDistanceMm: number;
  /** How deep a stone's centre must be inside the shape (mm): half a hole. */
  insetMm: number;
  /** Rounds of pushing per pass. Default 40. */
  iterations?: number;
  /**
   * How much further than the pitch the stones push each other apart, as a multiple of the pitch. Default 1.1 (the room left over beside the
   * edge row is shared out). 1 keeps to the chosen spacing: no stone is pushed further from another than the pitch.
   */
  spread?: number;
}

/**
 * How deep the middle of the part a point is in lies: the greatest depth within a window round it. A part with a middle less than `thinLimit`
 * deep is too narrow for two rows of stones, so it gets one row down its middle.
 */
function ridgeDepths(field: RegionField, radiusMm: number): Float32Array {
  const { cols, rows, sdf } = field;
  const r = Math.max(1, Math.ceil(radiusMm / field.cell));
  const horizontal = new Float32Array(sdf.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let best = -Infinity;
      for (let k = Math.max(0, x - r); k <= Math.min(cols - 1, x + r); k++) best = Math.max(best, sdf[y * cols + k]!);
      horizontal[y * cols + x] = best;
    }
  }
  const out = new Float32Array(sdf.length);
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      let best = -Infinity;
      for (let k = Math.max(0, y - r); k <= Math.min(rows - 1, y + r); k++) best = Math.max(best, horizontal[k * cols + x]!);
      out[y * cols + x] = best;
    }
  }
  return out;
}

class Buckets {
  private readonly map = new Map<number, number[]>();
  constructor(private readonly size: number) {}
  private key(cx: number, cy: number) {
    return cx * 100003 + cy;
  }
  add(i: number, x: number, y: number) {
    const k = this.key(Math.floor(x / this.size), Math.floor(y / this.size));
    const list = this.map.get(k);
    if (list) list.push(i);
    else this.map.set(k, [i]);
  }
  near(x: number, y: number, radius: number, visit: (i: number) => void) {
    const cx = Math.floor(x / this.size);
    const cy = Math.floor(y / this.size);
    const reach = Math.ceil(radius / this.size);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const list = this.map.get(this.key(cx + dx, cy + dy));
        if (list) for (const i of list) visit(i);
      }
    }
  }
}

function build(points: ReadonlyArray<{ x: number; y: number }>, size: number): Buckets {
  const b = new Buckets(size);
  points.forEach((p, i) => b.add(i, p.x, p.y));
  return b;
}

/** What the relaxation needs to know about where a stone may lie. */
interface Allowed {
  /** Whether the part at (x, y) is too narrow for two rows. */
  thin(x: number, y: number): boolean;
  /** How deep a centre must be there: half a hole, or the depth of the middle of a part that is shallower than that. */
  depth(x: number, y: number): number;
}

function makeAllowed(field: RegionField, o: RelaxOptions): Allowed {
  const thinLimit = o.insetMm + o.pitchMm / 2;
  const ridge = ridgeDepths(field, thinLimit * 1.25);
  const at = (x: number, y: number) => {
    const col = Math.floor((x - field.originX) / field.cell);
    const row = Math.floor((y - field.originY) / field.cell);
    if (col < 0 || row < 0 || col >= field.cols || row >= field.rows) return -Infinity;
    return ridge[row * field.cols + col]!;
  };
  return {
    thin: (x, y) => at(x, y) < thinLimit,
    // a cell of slack, because the field is on a grid
    depth: (x, y) => Math.min(o.insetMm, Math.max(at(x, y), field.cell)) - field.cell,
  };
}

/**
 * A pull towards a honeycomb. Each stone reads the direction of the honeycomb round it from its neighbours (the phase of the sixfold
 * angle sum), and every neighbour says where the stone would lie if the honeycomb were perfect: one `length` away from it, along the
 * nearest of the six directions. The pull is the mean of those places minus where the stone is.
 */
function latticeSnap(pts: PlacedStone[], fixed: boolean[], buckets: Buckets, reach: number, length: number): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(pts.length);
  const y = new Float64Array(pts.length);
  const SIXTH = Math.PI / 3;
  for (let i = 0; i < pts.length; i++) {
    if (fixed[i]) continue;
    const p = pts[i]!;
    const near: number[] = [];
    buckets.near(p.x, p.y, reach, (j) => {
      if (j !== i && Math.hypot(pts[j]!.x - p.x, pts[j]!.y - p.y) < reach) near.push(j);
    });
    if (near.length < 2) continue;
    let re = 0;
    let im = 0;
    for (const j of near) {
      const a = Math.atan2(pts[j]!.y - p.y, pts[j]!.x - p.x);
      re += Math.cos(6 * a);
      im += Math.sin(6 * a);
    }
    const theta = Math.atan2(im, re) / 6;
    let tx = 0;
    let ty = 0;
    for (const j of near) {
      const q = pts[j]!;
      const a = Math.atan2(p.y - q.y, p.x - q.x);
      const phi = theta + Math.round((a - theta) / SIXTH) * SIXTH;
      tx += q.x + Math.cos(phi) * length - p.x;
      ty += q.y + Math.sin(phi) * length - p.y;
    }
    x[i] = tx / near.length;
    y[i] = ty / near.length;
  }
  return { x, y };
}

/** Pushes the free stones apart for a number of rounds; the fixed ones never move. */
function push(field: RegionField, pts: PlacedStone[], fixed: boolean[], o: RelaxOptions, allowed: Allowed, rounds: number): void {
  // the stones are pushed apart a little further than the pitch, so room left over beside the edge row is shared by every row instead of left as an empty strip
  const reach = o.pitchMm * (o.spread ?? SPREAD);
  // the honeycomb the stones are pulled towards has the chosen spacing, a little more where the stones may spread
  const snapLength = o.pitchMm * (1 + ((o.spread ?? SPREAD) - 1) * 0.3);
  const h = field.cell;
  for (let round = 0; round < rounds; round++) {
    const buckets = build(pts, reach);
    const fx = new Float64Array(pts.length);
    const fy = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      if (fixed[i]) continue;
      const p = pts[i]!;
      buckets.near(p.x, p.y, reach, (j) => {
        if (j === i) return;
        const q = pts[j]!;
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const d = Math.hypot(dx, dy);
        if (d >= reach) return;
        // two stones on the same spot are pushed apart along a fixed direction, so the result does not depend on chance
        if (d < 1e-9) {
          fx[i]! += (i > j ? 1 : -1) * reach * 0.5;
          return;
        }
        const push = (reach - d) / d;
        fx[i]! += dx * push;
        fy[i]! += dy * push;
      });
    }
    // a round's step shrinks as the stones settle
    const gain = 0.5 * (1 - round / (rounds * 1.25));
    const cap = o.pitchMm * 0.3;
    const snap = latticeSnap(pts, fixed, buckets, o.pitchMm * 1.35, snapLength);
    const settle = 1 - round / (rounds * 1.25);
    for (let i = 0; i < pts.length; i++) {
      if (fixed[i]) continue;
      const p = pts[i]!;
      let mx = fx[i]! * gain + snap.x[i]! * SNAP_WEIGHT * settle;
      let my = fy[i]! * gain + snap.y[i]! * SNAP_WEIGHT * settle;
      const m = Math.hypot(mx, my);
      if (m > cap) {
        mx = (mx / m) * cap;
        my = (my / m) * cap;
      }
      let x = p.x + mx;
      let y = p.y + my;
      // keep inside the shape: step back along the slope of the field until the centre is deep enough
      for (let k = 0; k < 4; k++) {
        const depth = sampleField(field, x, y);
        const limit = allowed.depth(x, y);
        if (depth >= limit) break;
        const gx = sampleField(field, x + h, y) - sampleField(field, x - h, y);
        const gy = sampleField(field, x, y + h) - sampleField(field, x, y - h);
        const g = Math.hypot(gx, gy);
        if (!Number.isFinite(g) || g < 1e-9) {
          x = p.x;
          y = p.y;
          break;
        }
        const need = Number.isFinite(depth) ? limit - depth : o.pitchMm * 0.25;
        x += (gx / g) * need;
        y += (gy / g) * need;
      }
      if (sampleField(field, x, y) >= allowed.depth(x, y) - field.cell) {
        p.x = x;
        p.y = y;
      }
    }
  }
}

/** Drops the free one of every pair that is closer than `distance`. */
function dropCrowded(pts: PlacedStone[], fixed: boolean[], distance: number): { pts: PlacedStone[]; fixed: boolean[] } {
  const buckets = build(pts, distance);
  const drop = new Set<number>();
  for (let i = 0; i < pts.length; i++) {
    if (drop.has(i)) continue;
    const p = pts[i]!;
    buckets.near(p.x, p.y, distance, (j) => {
      if (j <= i || drop.has(j) || drop.has(i)) return;
      const q = pts[j]!;
      if (Math.hypot(p.x - q.x, p.y - q.y) >= distance) return;
      if (!fixed[j]) drop.add(j);
      else if (!fixed[i]) drop.add(i);
    });
  }
  return { pts: pts.filter((_, i) => !drop.has(i)), fixed: fixed.filter((_, i) => !drop.has(i)) };
}

/** Puts a stone in every hole that is bigger than the honeycomb leaves, deepest first. Returns how many were added. */
function fillHoles(field: RegionField, pts: PlacedStone[], fixed: boolean[], o: RelaxOptions, allowed: Allowed, lastRow: number, holeShare: number): number {
  const need = Math.max(o.minCentreDistanceMm, o.pitchMm * holeShare);
  // candidates: a coarse grid over the shape, and every cell of the narrow parts (a part 1 mm wide would fall between the points of a coarse grid)
  const every = Math.max(1, Math.round(o.pitchMm / 4 / field.cell));
  const buckets = build(pts, need);
  const candidates: Array<{ x: number; y: number; depth: number }> = [];
  for (let row = 0; row < field.rows; row++) {
    for (let col = 0; col < field.cols; col++) {
      const x = field.originX + (col + 0.5) * field.cell;
      const y = field.originY + (row + 0.5) * field.cell;
      const depth = field.sdf[row * field.cols + col]!;
      if (depth < allowed.depth(x, y)) continue;
      if (allowed.thin(x, y) || (col % every === 0 && row % every === 0)) candidates.push({ x, y, depth });
    }
  }
  candidates.sort((a, b) => b.depth - a.depth || a.y - b.y || a.x - b.x);
  let added = 0;
  for (const c of candidates) {
    let free = true;
    buckets.near(c.x, c.y, need, (i) => {
      if (Math.hypot(pts[i]!.x - c.x, pts[i]!.y - c.y) < need) free = false;
    });
    if (!free) continue;
    pts.push({ x: c.x, y: c.y, row: lastRow + 1, kind: 'fill' });
    fixed.push(false);
    buckets.add(pts.length - 1, c.x, c.y);
    added++;
  }
  return added;
}

/**
 * Evens out the fill. `placed` is the layout from `layoutRows` with its edge rows (kind `edge` and `row`), which stay put; the stones of kind
 * `fill` are the ones that move, and some are added or dropped. Returns a new list.
 */
export function relaxFill(field: RegionField, placed: readonly PlacedStone[], options: RelaxOptions): PlacedStone[] {
  const rounds = options.iterations ?? 40;
  let pts: PlacedStone[] = placed.map((p) => ({ ...p }));
  const allowed = makeAllowed(field, options);
  // the edge rows stay put, except in parts too narrow for two rows: there the rows from the two sides would run into each other, so
  // those stones are moved like the fill, into one row down the middle
  let fixed = pts.map((p) => p.kind !== 'fill' && (options.lockBoundary || !allowed.thin(p.x, p.y)));
  const lastRow = pts.reduce((m, p) => Math.max(m, p.row), 0);
  push(field, pts, fixed, options, allowed, rounds);
  // holes that remain get a stone, then everything settles again; a stone left too close to another is dropped
  for (let pass = 0; pass < 3; pass++) {
    const added = fillHoles(field, pts, fixed, options, allowed, lastRow, 0.95);
    push(field, pts, fixed, options, allowed, rounds);
    const kept = dropCrowded(pts, fixed, Math.max(options.minCentreDistanceMm, options.pitchMm * 0.8));
    const dropped = pts.length - kept.pts.length;
    pts = kept.pts;
    fixed = kept.fixed;
    if (added === 0 && dropped === 0) break;
  }
  // the last word: nothing may be closer than the material allows
  pts = dropCrowded(pts, fixed, options.minCentreDistanceMm).pts;
  return pts.sort((p, q) => p.y - q.y || p.x - q.x).map((p) => ({ ...p, x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 }));
}
