import type { Point } from '../types/index';
import { extractContours, type ContourLoop } from './contours';
import { dist, sampler, unit } from './partMap';
import { sampleField, type RegionField } from './regionField';

const pi = Math.PI;
const mod = (x: number, n: number) => ((x % n) + n) % n;
export type Axis = { origin: Point; angle: number; error: number };

export function frame({ origin, angle }: Pick<Axis, 'origin' | 'angle'>) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const local = (p: Point) => ({
    x: (p.x - origin.x) * c + (p.y - origin.y) * s,
    y: (p.y - origin.y) * c - (p.x - origin.x) * s
  });
  const world = (x: number, y: number) => ({ x: origin.x + x * c - y * s, y: origin.y + x * s + y * c });
  return { local, world };
}

// Sample the closed curve at equal arc lengths, smoothing over a fraction
// of one pitch. Features smaller than a stone should not steer entire rows.
export function boundary(loop: ContourLoop, pitch: number) {
  const path = sampler([...loop.points, loop.points[0]!]);
  const n = Math.min(1024, Math.max(16, Math.round(path.length * 5 / pitch)));
  const ds = path.length / n;
  const raw = Array.from({ length: n }, (_, i) => path.at(i * ds));
  const points = raw.map((p, i) => {
    const a = raw[mod(i - 1, n)]!, b = raw[(i + 1) % n]!;
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
  const at = (i: number) => points[mod(i, n)]!;
  const span = Math.min(Math.floor(n / 8), Math.max(2, Math.round(pitch / ds)));
  function bend(i: number, k: number) {
    const u = unit(at(i - k), at(i)), v = unit(at(i), at(i + k));
    return Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
  }
  const bends = points.map((_, i) => bend(i, span));
  const corners: number[] = [];
  const order = points.map((_, i) => i).sort((a, b) => Math.abs(bends[b]!) - Math.abs(bends[a]!));
  for (const i of order) {
    const turn = Math.abs(bends[i]!);
    if (turn < .66) break;
    if (turn < .71 * Math.abs(bend(i, 2 * span))) continue;
    if (corners.every(j => Math.min(Math.abs(i - j), n - Math.abs(i - j)) > span)) corners.push(i);
  }
  corners.sort((a, b) => a - b);
  return { points, corners, bends, span, ds, at, bend };
}

// An axis must pass through the ink centroid. Test the reflected edge
// against the signed distance field and reject even small unmatched tips.
function axesOf(field: RegionField, origin: Point, points: Point[], pitch: number) {
  function measure(angle: number) {
    const c = Math.cos(2 * angle), s = Math.sin(2 * angle);
    let sum = 0, worst = 0;
    for (const p of points) {
      const x = p.x - origin.x, y = p.y - origin.y;
      const d = Math.abs(sampleField(field, origin.x + c * x + s * y, origin.y + s * x - c * y));
      worst = Math.max(worst, d);
      sum += d * d;
    }
    return { origin, angle: mod(angle, pi), error: Math.sqrt(sum / points.length), worst };
  }
  const step = pi / 180;
  const grid = Array.from({ length: 180 }, (_, i) => measure(i * step));
  const axes: Axis[] = [];
  for (let i = 0; i < grid.length; i++) {
    let a = grid[i]!;
    if (!Number.isFinite(a.error) || a.error > grid[mod(i - 1, 180)]!.error || a.error > grid[(i + 1) % 180]!.error) continue;
    for (let j = -9; j <= 9; j++) {
      const trial = measure((i + j / 10) * step);
      if (trial.error < a.error) a = trial;
    }
    // Resolve sub-cell ties in favour of an exact horizontal or vertical.
    const cardinal = measure(Math.round(a.angle * 2 / pi) * pi / 2);
    if (Math.abs(Math.sin(a.angle - cardinal.angle)) < .005 && cardinal.error <= a.error + .15 * field.cell) a = cardinal;
    if (a.error > Math.max(.085 * pitch, .95 * field.cell) || a.worst > Math.max(.28 * pitch, 2.4 * field.cell)) continue;
    if (axes.every(b => Math.abs(Math.sin(a.angle - b.angle)) > .12)) axes.push(a);
  }
  return axes.sort((a, b) => a.error - b.error);
}

export function analyseShape(field: RegionField, pitch: number) {
  const loops = extractContours(field, 0), loop = loops[0];
  if (!loop || loop.length < 6 * pitch || loops.length > 32) return;
  const { points, corners, bends, span, at, bend, ds } = boundary(loop, pitch);
  const n = points.length;
  let sx = 0, sy = 0, count = 0;
  for (let i = 0; i < field.mask.length; i++) if (field.mask[i]) {
    sx += i % field.cols;
    sy += Math.floor(i / field.cols);
    count++;
  }
  const origin = { x: field.originX + (sx / count + .5) * field.cell, y: field.originY + (sy / count + .5) * field.cell };
  const radii = points.map(p => dist(origin, p));
  const radius = radii.reduce((a, b) => a + b, 0) / n;
  const round = loops.length === 1 && radii.every(r => Math.abs(r - radius) < Math.max(.08 * pitch, field.cell));
  const edges = loops.slice(1).flatMap(l => boundary(l, pitch).points);
  const axes = round ? [0, pi / 2].map(angle => ({ origin, angle, error: 0 })) :
    axesOf(field, origin, points.concat(edges), pitch);

  // Split sustained curvature at inflections and at sharp corners. A
  // longer baseline suppresses stair-stepping on imported raster edges.
  const sides = corners.map(i => bends[i]! > 0 ? 1 : -1);
  const winding = points.reduce((v, p, i) => v + p.x * at(i + 1).y - p.y * at(i + 1).x, 0) > 0 ? 1 : -1;
  const tips = corners.filter((_, j) => sides[j] === winding).map(at);
  const notches = corners.filter((_, j) => sides[j] !== winding).map(at);
  const k = 2 * span;
  const tags = points.map((_, i) => {
    if (corners.some(j => Math.min(Math.abs(i - j), n - Math.abs(i - j)) < k)) return 2;
    const turn = bend(i, k);
    return Math.abs(turn) < .078 ? 0 : Math.sign(turn);
  });
  const arcs: Point[][] = [];
  const lines: { angle: number; length: number }[] = [];
  let start = tags.findIndex((v, i) => v !== tags[mod(i - 1, n)]);
  if (start < 0) start = 0;
  for (let i = start; i < start + n;) {
    let j = i + 1;
    const tag = tags[i % n];
    while (j < start + n && tags[j % n] === tag) j++;
    if (tag === 0 && j - i >= span) {
      const a = at(i - span), b = at(j + span - 1);
      lines.push({ angle: mod(Math.atan2(b.y - a.y, b.x - a.x), pi), length: dist(a, b) });
    } else if (tag !== 2 && tag !== 0 && (j - i) * ds >= 1.5 * pitch) {
      arcs.push(Array.from({ length: j - i }, (_, t) => at(i + t)));
    }
    i = j;
  }
  lines.sort((a, b) => b.length - a.length);
  const extent = (a: Axis) => {
    const { local } = frame(a);
    return points.reduce((sum, p) => sum + local(p).x ** 2, 0);
  };
  // With several equivalent axes (square, regular polygon), favour
  // a long straight edge over a diagonal through two vertices.
  const longest = lines.length && axes.length < 5 ? lines[0]!.angle : Math.PI / 2;
  const support = (a: Axis) => extent(a) * (1 + .015 * Math.cos(2 * (a.angle - longest)));
  axes.sort((a, b) => support(b) - support(a));
  const direction = lines[0]?.angle ?? axes[0]?.angle ?? 0;
  return { origin, axes, tips, notches, arcs: round ? [points] : arcs, lines, direction, radius, round, points };
}
export type ShapeAnalysis = NonNullable<ReturnType<typeof analyseShape>>;
