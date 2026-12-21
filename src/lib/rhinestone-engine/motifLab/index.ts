import { seededRandom } from '../allOver/allOverShapes';
import type { ZODIAC_SIGN_IDS } from '../allOver/zodiacSign';
import { pointInPolygon } from '../fill/polygonFill';
import { polygonBounds } from '../garment/polygon';
import { roundMm } from '../geometry/rounding';
import { getPolylineLength, samplePolylineBySpacing } from '../path/polyline';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import type { Point } from '../types';
import { drawing } from './drawings';
import type { Strand } from './paths';

export interface MotifOptions {
  kind:
    | 'butterfly'
    | 'heart'
    | 'bow'
    | 'flame'
    | 'star'
    | 'flower'
    | 'orbit'
    | 'skull'
    | 'pocket'
    | 'dragon'
    | 'grid'
    | 'zodiac';
  style: 'none' | 'y2k' | 'tribal' | 'coquette' | 'gothic' | 'minimal';
  detail: 1 | 2 | 3;
  decoration: 'none' | 'stars' | 'hearts' | 'sparkles';
  fill: 'outline' | 'solid' | 'fade';
  /** Width incl. the outside edges of the holes, in mm. */
  width: number;
  hole: number;
  gap: number;
  budget: number;
  seed: number;
  wing?: 'auto' | 'round' | 'sharp' | 'fire' | 'asymmetric';
  sign?: (typeof ZODIAC_SIGN_IDS)[number];
  repeat?: 2 | 3 | 4 | 5;
}

export type MotifStone = Point & { accent: boolean };
export interface Motif {
  stones: MotifStone[];
  width: number;
  height: number;
}

// Pin tips and corners before distributing stones along the smooth runs.
function segments(points: Point[]) {
  const runs: Point[][] = [];
  let start = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1];
    const x = b.x - a.x,
      y = b.y - a.y,
      u = c.x - b.x,
      v = c.y - b.y;
    if (
      x * u + y * v < 0.85 * Math.hypot(x, y) * Math.hypot(u, v) ||
      (x * u < 0 && Math.abs(b.x) > Math.max(Math.abs(a.x), Math.abs(c.x)))
    ) {
      runs.push(points.slice(start, i + 1));
      start = i;
    }
  }
  runs.push(points.slice(start));
  return runs.map((points) => ({ points, length: getPolylineLength({ points }) }));
}

function fit(o: MotifOptions) {
  const { strands, mirror } = drawing(o);
  if (!strands.length) throw new RangeError('Okänt motiv.');
  const raw = polygonBounds(strands.flatMap((s) => s.points));
  const span = mirror ? 2 * raw.maxX : raw.maxX - raw.minX;
  const scale = (o.width - o.hole - 0.0002) / span;
  for (const s of strands)
    for (const p of s.points) {
      p.x *= scale;
      p.y *= scale;
    }
  // A decorative glint cannot displace the motif's load-bearing contours.
  const lines = strands
    .map((s) => ({ ...s, runs: segments(s.points) }))
    .sort((a, b) => Number(!!a.fine) - Number(!!b.fine));
  const bounds = polygonBounds(strands.flatMap((s) => s.points));
  return { mirror, lines, bounds };
}

// Accept a symmetric pair atomically, recording right-hand points only.
// The reflection across x=0 can never be closer than the same-side point.
function layout(mirror: boolean, pitch: number) {
  const groups: MotifStone[][] = [];
  const grid = new Map<number, Point[]>();
  const key = (col: number, row: number) => row * 8192 + col;
  let count = 0;
  function add(p: Point, accent = false) {
    let x = roundMm(p.x, 4);
    const y = roundMm(p.y, 4);
    if (mirror && x < 0) return;
    if (mirror && x < pitch / 2) x = 0;
    const c = Math.floor(x / pitch),
      r = Math.floor(y / pitch);
    for (let i = c - 1; i <= c + 1; i++)
      for (let j = r - 1; j <= r + 1; j++) {
        const near = grid.get(key(i, j));
        if (near?.some((q) => (x - q.x) ** 2 + (y - q.y) ** 2 < pitch * pitch)) return;
      }
    const group = [{ x, y, accent }];
    if (mirror && x > 0) group.push({ x: -x, y, accent });
    groups.push(group);
    count += group.length;
    const cell = key(c, r);
    const bucket = grid.get(cell) || [];
    bucket.push(group[0]);
    grid.set(cell, bucket);
  }
  return {
    groups,
    add,
    get count() {
      return count;
    },
  };
}

function fill(o: MotifOptions, plan: ReturnType<typeof fit>, rows: ReturnType<typeof layout>, pitch: number) {
  const { minX, maxX, minY, maxY } = plan.bounds;
  const solids: Strand[] = plan.lines.filter((s) => s.region === 'solid');
  const gaps = plan.lines.filter((s) => s.region === 'void');
  const random = seededRandom(o.seed + 643);
  const step = pitch * Math.sqrt(0.75);
  const left = plan.mirror ? 0 : minX;
  for (let row = 1; row * step < maxY - minY; row++) {
    const y = minY + row * step;
    for (let x = left + (row % 2) * pitch * 0.5; x <= maxX; x += pitch) {
      const p = { x, y };
      const solid = solids.find((s) => pointInPolygon(p, s.points));
      if (!solid || gaps.some((s) => pointInPolygon(p, s.points))) continue;
      if (o.fill === 'fade' && random() < 0.08 + (0.86 * (y - minY)) / (maxY - minY)) continue;
      rows.add(p, solid.accent);
    }
  }
}

function render(o: MotifOptions, plan: ReturnType<typeof fit>, pitch: number) {
  const rows = layout(plan.mirror, pitch);
  for (const line of plan.lines) {
    // At twelve pitches across the whole motif a small ornament would be
    // reduced to a single stray stone. Reserve that spacing for the silhouette.
    if (line.fine && pitch * 12 > o.width) continue;
    for (const run of line.runs) {
      const { points, length } = run;
      const n = Math.floor(length / (pitch * 1.012));
      rows.add(points[0], line.accent);
      rows.add(points[points.length - 1], line.accent);
      if (n > 1) {
        const sample = samplePolylineBySpacing(run, length / n);
        for (let i = 1; i < n; i++) rows.add(sample[i], line.accent);
      }
    }
  }
  if (o.fill !== 'outline' && rows.count <= o.budget) fill(o, plan, rows, pitch * 1.005);
  return rows;
}

// Very sparse requests (e.g. 40 stones shared by 25 tiles) can leave too
// many anchored corners. Keep whole pairs and the most distant features first.
function reduceGroups(groups: MotifStone[][], budget: number) {
  const stones: MotifStone[] = [];
  const distances = groups.map(([p]) => Math.abs(p.x));
  while (stones.length < budget) {
    let winner = -1;
    for (let i = 0; i < groups.length; i++) {
      if (distances[i] < 0 || groups[i].length > budget - stones.length) continue;
      if (winner < 0 || distances[i] > distances[winner]) winner = i;
    }
    if (winner < 0) break;
    const [p] = groups[winner];
    const first = !stones.length;
    stones.push(...groups[winner]);
    distances[winner] = -1;
    for (let j = 0; j < groups.length; j++) {
      const [q] = groups[j];
      const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      distances[j] = first && j !== winner ? d : Math.min(distances[j], d);
    }
  }
  return stones;
}

export function generateMotif(o: MotifOptions): Motif {
  if (
    ![o.hole, o.width, o.gap, o.budget, o.seed].every(Number.isFinite) ||
    o.hole < 1 ||
    o.width <= o.hole + 0.001 ||
    o.width > 600 ||
    o.gap < 0 ||
    !Number.isSafeInteger(o.seed) ||
    ![1, 2, 3].includes(o.detail) ||
    !Number.isInteger(o.budget) ||
    o.budget < 1 ||
    o.budget > 40000 ||
    (o.repeat !== undefined && ![2, 3, 4, 5].includes(o.repeat))
  ) {
    throw new RangeError('Kontrollera bredd, hål, avstånd och stenbudget.');
  }
  const plan = fit(o);
  // Allow for rounding in the Studio object and again in the cut SVG.
  const minimum = o.hole + Math.max(o.gap, getMinimumEdgeSpacingMm()) + 0.015;
  let pitch = minimum;
  let rows = render(o, plan, pitch);
  for (let i = 0; rows.count > o.budget && i < 6; i++) {
    pitch *= Math.max(1.035, Math.sqrt(rows.count / o.budget));
    rows = render(o, plan, pitch);
  }
  const stones = rows.count > o.budget ? reduceGroups(rows.groups, o.budget) : rows.groups.flat();
  if (!stones.length) throw new RangeError('För få stenar för att skapa ett motiv.');
  const b = polygonBounds(stones);
  // Tight budgets can suppress an outer point. Recover the exact requested
  // footprint by expanding centre distances uniformly, never shrinking holes.
  const span = roundMm(b.maxX - b.minX, 4);
  const target = o.width - o.hole;
  const expand = span > 0 ? target / span : 1;
  for (const p of stones) {
    p.x = (p.x - b.minX) * expand + o.hole / 2;
    p.y = (p.y - b.minY) * expand + o.hole / 2;
  }
  return { stones, width: span > 0 ? o.width : o.hole, height: (b.maxY - b.minY) * expand + o.hole };
}
