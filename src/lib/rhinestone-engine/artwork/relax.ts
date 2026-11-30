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

export interface RelaxOptions {
  /** The centre-to-centre distance the fill aims for (mm). */
  pitchMm: number;
  /** Hard floor: no two stones closer than this (mm). */
  minCentreDistanceMm: number;
  /** How deep a stone's centre must be inside the shape (mm): half a hole. */
  insetMm: number;
  /** Rounds of pushing per pass. Default 40. */
  iterations?: number;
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

/** Pushes the free stones apart for a number of rounds; the fixed ones never move. */
function push(field: RegionField, pts: PlacedStone[], fixed: boolean[], o: RelaxOptions, rounds: number): void {
  const reach = o.pitchMm * 1.0;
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
    for (let i = 0; i < pts.length; i++) {
      if (fixed[i]) continue;
      const p = pts[i]!;
      let mx = fx[i]! * gain;
      let my = fy[i]! * gain;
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
        if (depth >= o.insetMm) break;
        const gx = sampleField(field, x + h, y) - sampleField(field, x - h, y);
        const gy = sampleField(field, x, y + h) - sampleField(field, x, y - h);
        const g = Math.hypot(gx, gy);
        if (!Number.isFinite(g) || g < 1e-9) {
          x = p.x;
          y = p.y;
          break;
        }
        const need = Number.isFinite(depth) ? o.insetMm - depth : o.pitchMm * 0.25;
        x += (gx / g) * need;
        y += (gy / g) * need;
      }
      if (sampleField(field, x, y) >= o.insetMm - field.cell) {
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
function fillHoles(field: RegionField, pts: PlacedStone[], fixed: boolean[], o: RelaxOptions, lastRow: number, holeShare: number): number {
  const need = Math.max(o.minCentreDistanceMm, o.pitchMm * holeShare);
  const step = Math.max(field.cell, o.pitchMm / 4);
  const buckets = build(pts, need);
  const candidates: Array<{ x: number; y: number; depth: number }> = [];
  for (let y = field.originY + step / 2; y < field.originY + field.rows * field.cell; y += step) {
    for (let x = field.originX + step / 2; x < field.originX + field.cols * field.cell; x += step) {
      const depth = sampleField(field, x, y);
      if (depth >= o.insetMm) candidates.push({ x, y, depth });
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
  let fixed = pts.map((p) => p.kind !== 'fill');
  const lastRow = pts.reduce((m, p) => Math.max(m, p.row), 0);
  if (!fixed.some((f) => !f) && !pts.some((p) => p.kind === 'fill')) {
    // nothing free yet: the holes are filled below
  }

  push(field, pts, fixed, options, rounds);
  // holes that remain get a stone, then everything settles again; a stone left too close to another is dropped
  for (let pass = 0; pass < 3; pass++) {
    const added = fillHoles(field, pts, fixed, options, lastRow, 0.95);
    push(field, pts, fixed, options, rounds);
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
