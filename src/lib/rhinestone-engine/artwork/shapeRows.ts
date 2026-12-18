import type { Point } from '../types/index';
import type { Design } from './design';
import { extractContours, type ContourLoop } from './contours';
import { analyseShape, boundary, frame, type ShapeAnalysis, type Axis } from './shapeAnalysis';
import { dist, sampler, type Part } from './partMap';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { neighbours, rhythm } from './guidedRows';
import { isolatedCount } from './composition';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import { assess, counts, probes, inside, type Pair, type Dot, type Spec } from './sizeQuality';

type Kind = 'rings' | 'contour' | 'direction' | 'mirror';
type RowSet = { kind: Kind; dots: Dot[] };

// Commit each reflected pair together, including after rounding to the
// cutter's grid. Never drop one member to get past a spacing conflict.
export function builder(part: Part, size: Spec, axis?: Axis, preserveEdge = false) {
  const basis = axis && frame(axis);
  const dots: Dot[] = [], cells = new Map<number, Dot[]>();
  const step = size.minCentreDistanceMm + .001;
  function place(p: Point, fixed = false, stock = size) {
    const local = basis?.local(p);
    const group = local && basis ? (Math.abs(local.y) < .02 * step ?
      [basis.world(local.x, 0)] : [p, basis.world(local.x, -local.y)]) : [p];
    const batch = group.map(q => ({ ...snap(q), size: stock, fixed }));
    if (batch.length === 2 && dist(batch[0]!, batch[1]!) < stock.minCentreDistanceMm + .001) return;
    const keys: number[] = [];
    for (const q of batch) {
      if (!inside(part, q)) return;
      if (!preserveEdge && sampleField(part.field, q.x, q.y) < stock.visible / 2 - part.field.cell) return;
      const key = Math.floor(q.y / step) * 100000 + Math.floor(q.x / step);
      keys.push(key);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        if (cells.get(key + i * 100000 + j)?.some(r => dist(q, r) < (stock.minCentreDistanceMm + r.size.minCentreDistanceMm) / 2 + .001)) return;
      }
    }
    batch.forEach((q, i) => {
      const key = keys[i]!;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(q);
      dots.push(q);
    });
  }
  return { dots, place };
}

// Split the offset curve at its true corners and the mirror crossings.
// Distribute the residual length over the entire span between anchors.
function along(loop: ContourLoop, axis: Axis | undefined, target: number, min: number) {
  const { points, corners } = boundary(loop, target);
  const basis = axis && frame(axis);
  const path: Point[] = [], breaks: number[] = [];
  for (const [i, p] of points.entries()) {
    if (corners.includes(i)) breaks.push(path.length);
    path.push(p);
    if (!basis) continue;
    const q = points[(i + 1) % points.length]!;
    const a = basis.local(p), b = basis.local(q);
    if ((a.y >= 0) !== (b.y >= 0)) {
      breaks.push(path.length);
      path.push(basis.world(a.x + (b.x - a.x) * a.y / (a.y - b.y), 0));
    }
  }
  if (!breaks.length) breaks.push(0);
  const anchors: Point[] = [], rest: Point[] = [];
  for (const [i, start] of breaks.entries()) {
    const end = breaks[i + 1] ?? breaks[0]! + path.length;
    const span = sampler(Array.from({ length: end - start + 1 }, (_, j) => path[(start + j) % path.length]!));
    if (basis && basis.local(span.at(span.length / 2)).y < 0) continue;
    const count = Math.max(1, Math.min(Math.floor(span.length / min), Math.round(span.length / target)));
    anchors.push(span.at(0), span.at(span.length));
    for (let j = 1; j < count; j++) rest.push(span.at(j * span.length / count));
  }
  return anchors.concat(rest);
}

// Estimate each interior cell by radial samples of the bisectors to
// neighbouring centres. Only pull toward unusually open sectors. Move
// reflected partners together and reserve half of each available gap.
export function evenCore(initial: Dot[], axis?: Axis, passes = 3) {
  const basis = axis && frame(axis);
  let dots = initial;
  const rays = Array.from({ length: 32 }, (_, i) => ({ x: Math.cos(i * Math.PI / 16), y: Math.sin(i * Math.PI / 16) }));
  for (let pass = 0; pass < passes; pass++) {
    const near = neighbours(dots);
    const next = dots.slice();
    for (let i = 0; i < dots.length; i++) {
      const p = dots[i]!;
      if (p.fixed) continue;
      const local = basis?.local(p);
      if (local && local.y < -.002) continue;
      const pitch = p.size.pitchMm;
      const links = near(p).filter(q => p !== q && dist(p, q) < 2 * pitch).map(q => ({
        x: q.x - p.x, y: q.y - p.y, d: dist(p, q), limit: (p.size.minCentreDistanceMm + q.size.minCentreDistanceMm) / 2
      }));
      let x = 0, y = 0;
      for (const ray of rays) {
        let reach = .95 * pitch;
        for (const v of links) {
          const dot = ray.x * v.x + ray.y * v.y;
          if (dot > 0) reach = Math.min(reach, v.d ** 2 / (2 * dot));
        }
        const weight = Math.max(0, reach - .67 * pitch);
        x += weight * ray.x;
        y += weight * ray.y;
      }
      let scale = Math.min(.25, .085 * pitch / (Math.hypot(x, y) || 1));
      for (const v of links) {
        const closing = (x * v.x + y * v.y) / v.d;
        if (closing > 0) scale = Math.min(scale, Math.max(0, v.d - v.limit - .004) / (2 * closing));
      }
      const q = { x: p.x + scale * x, y: p.y + scale * y };
      if (basis && local) {
        const a = basis.local(q);
        if (Math.abs(local.y) < .002) {
          next[i] = { ...p, ...snap(basis.world(a.x, 0)) };
          continue;
        }
        const j = [i - 1, i + 1].find(k => dots[k] && dist(dots[k]!, basis.world(local.x, -local.y)) < .004);
        if (j === undefined) continue;
        next[j] = { ...dots[j]!, ...snap(basis.world(a.x, -a.y)) };
      }
      next[i] = { ...p, ...snap(q) };
    }
    dots = next;
  }
  return dots;
}

export function shapeRows(part: Part, size: Spec, shape: ShapeAnalysis, design: Design, rim = size) {
  const options: RowSet[] = [];
  const mixed = size.id !== rim.id;
  const min = size.minCentreDistanceMm + .006;
  const target = design === 'coverage' ? min + .04 : size.pitchMm * (design === 'elegant' ? 1.16 : 1);
  const rimMin = rim.minCentreDistanceMm + .006;
  const edgeStep = mixed ? Math.max(rimMin, rim.pitchMm * target / size.pitchMm) : target;
  const inset = rim.holeDiameterMm / 2;
  const axis = shape.axes[0];
  const { field } = part;
  if (shape.round) {
    const radius = shape.radius - inset;
    const reach = radius + (target - edgeStep) / 2;
    const rings = Math.min(Math.floor(reach / min), Math.round(reach / target));
    if (rings < 2) return options;
    const b = builder(part, size);
    b.place(shape.origin);
    for (let i = 1; i <= rings; i++) {
      const outer = i === rings;
      const r = outer ? radius : i * reach / rings;
      const limit = Math.floor(Math.PI / Math.asin((outer ? rimMin : min) / (2 * r)));
      const n = Math.max(4, 2 * Math.min(Math.floor(limit / 2), Math.round(Math.PI * r / (outer ? edgeStep : target))));
      for (let j = 0; j < n; j++) {
        const a = 2 * Math.PI * (j + (i % 2 && i !== rings ? .5 : 0)) / n;
        b.place({ x: shape.origin.x + r * Math.cos(a), y: shape.origin.y + r * Math.sin(a) }, outer, outer ? rim : size);
      }
    }
    return [{ kind: 'rings', dots: b.dots }] as RowSet[];
  }

  // Parallel offsets preserve the local tangent through a lobe and split
  // automatically at narrow necks. Limit full-field walks on large masks.
  const budget = Math.min(24, Math.floor(14000000 / field.mask.length));
  const layers = 1 + Math.ceil(part.peak.radius / target);
  if (layers <= budget && (shape.arcs.length || shape.tips.length || axis)) {
    const b = builder(part, size, axis);
    for (let i = 0; i < layers; i++) {
      const loops = extractContours(field, inset + i * target - (i ? (target - edgeStep) / 2 : 0));
      if (!loops.length || loops.length > 32) break;
      for (const loop of loops) {
        if (loop.length < 2 * min) continue;
        const row = i ? along(loop, axis, target, min) : along(loop, axis, edgeStep, rimMin);
        if (!i) {
          // A constant inset retreats too far at acute corners. Start the
          // rim at the measured tip, moving only along its inward bisector.
          for (const tip of shape.tips) {
            let closest: Point | undefined;
            for (const p of row) if (!closest || dist(p, tip) < dist(closest, tip)) closest = p;
            if (!closest) continue;
            const d = dist(closest, tip);
            if (d <= .6 * edgeStep || d > 1.4 * edgeStep) continue;
            const f = .56 * edgeStep / d;
            b.place({ x: tip.x + f * (closest.x - tip.x), y: tip.y + f * (closest.y - tip.y) }, true, rim);
          }
        }
        for (const p of row) b.place(p, i === 0, i ? size : rim);
      }
    }
    b.place(shape.origin);
    options.push({ kind: 'contour', dots: evenCore(b.dots, axis) });
  }

  // Fit complete rows to sustained straight edges. Prefer a measured
  // mirror direction when parallel or perpendicular to the long side.
  if (!mixed && (shape.lines.length || axis)) {
    const angle = axis?.angle ?? shape.direction;
    const { local, world } = frame({ origin: shape.origin, angle });
    const projected = shape.points.map(local);
    const range = (key: 'x' | 'y') => {
      const values = projected.map(p => p[key]);
      return [Math.min(...values) + inset, Math.max(...values) - inset] as const;
    };
    const [left, right] = range('x'), [top, bottom] = range('y');
    const nx = Math.min(Math.floor((right - left) / min), Math.round((right - left) / target));
    if (nx < 2) return options;
    for (const stagger of [false, true]) {
      const dy = stagger ? Math.sqrt(.75) : 1;
      const ny = Math.min(Math.floor((bottom - top) / (min * dy)), Math.round((bottom - top) / (target * dy)));
      if (ny < 2 || nx * ny > 6000) continue;
      const b = builder(part, size, axis);
      for (let j = 0; j <= ny; j++) {
        const y = top + (bottom - top) * j / ny;
        for (let i = 0; i <= nx; i++) {
          const x = left + (right - left) * (i + (stagger && j % 2 ? .5 : 0)) / nx;
          if (x > right + .001) continue;
          const p = world(x, y);
          if (axis && y < -.01 * target) continue;
          b.place(p, j === 0 || j === ny || i === 0 || i === nx);
        }
      }
      options.push({ kind: 'direction', dots: b.dots });
    }
  }
  return options;
}

// If a full offset breaks down at a sharp tip, preserve a well-covered
// half of P. Snap near-axis centres onto one line before reflecting each
// side independently. The same quality gates apply to these candidates.
function mirroredRows(part: Part, base: Dot[], size: Spec, axis: Axis): RowSet[] {
  const { local, world } = frame(axis);
  const localDots = base.map(p => ({ p, ...local(p) }));
  return [-1, 1].map(sign => {
    // Original perimeter centres may approach a pointed tip more
    // closely than an inset ring. Check both centres against the mask.
    const b = builder(part, size, axis, true);
    const seam = size.minCentreDistanceMm * .501;
    const half = localDots.filter(q => sign * q.y >= seam);
    const centre = localDots.filter(q => Math.abs(q.y) < seam)
      .sort((a, b) => Math.abs(a.y) - Math.abs(b.y));
    for (const { p, x } of centre) b.place(world(x, 0), p.fixed);
    for (const { p } of half) b.place(p, p.fixed);
    return { kind: 'mirror', dots: b.dots };
  });
}

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };

// Cache the measured boundary per part and the actual layouts per stock.
// Re-assess the old and new dots on the same probes after scene adjustments.
export function shapePlanner(pair: Pair, design: Design) {
  const measured = new Map<Part, ShapeAnalysis | undefined>();
  const cache = new Map<Part, Map<string, RowSet[]>>();
  return (part: Part, base: Choice): Choice => {
    if (part.role !== 'fill' || part.holes.length || part.field.mask.length > 1200000 ||
      base.method === 'locked' || base.dots.length < 24 || base.dots.length > 2400 ||
      base.dots.some(p => p.lockId !== undefined)) return base;
    const size = base.after.large ? pair.large : pair.small;
    const rim = base.after.small ? pair.small : size;
    if (part.peak.radius < 2 * size.pitchMm) return base;
    if (!measured.has(part)) measured.set(part, analyseShape(part.field, pair.small.pitchMm));
    const shape = measured.get(part);
    if (!shape) return base;
    if (!cache.has(part)) cache.set(part, new Map());
    const plans = cache.get(part)!;
    const key = size.id + rim.id;
    if (!plans.has(key)) plans.set(key, shapeRows(part, size, shape, design, rim));
    const axis = shape.axes[0];
    const options = plans.get(key)!.slice();
    if (axis && !shape.round && size === rim) options.push(...mirroredRows(part, base.dots, size, axis));
    if (!options.length) return base;
    const samples = probes(part, pair.small.pitchMm);
    const ref = assess(part, pair, samples, base.dots);
    const density = (dots: Dot[]) => dots.reduce((sum, p) => sum + p.size.visible ** 2, 0);
    const landmarks = [...shape.tips, ...shape.notches];
    const distance = (p: Point, dots: Dot[]) => dots.reduce((best, q) => Math.min(best, dist(p, q) / q.size.pitchMm), Infinity);
    // A corner already within one visible stone radius of the boundary
    // sample plus a small margin is served, even if P placed it closer.
    const limits = landmarks.map(p => Math.max(.60, distance(p, base.dots) + .16));
    const beat = rhythm(base.dots), alone = isolatedCount(base.dots);
    let winner = base, best = 0;
    for (const { kind, dots } of options) {
      const after = counts(dots, pair);
      if (!!after.small !== !!base.after.small || !!after.large !== !!base.after.large) continue;
      const ratio = density(dots) / density(base.dots);
      if (ratio < (design === 'coverage' ? .975 : .89) || (design === 'elegant' && ratio > 1.06)) continue;
      const grade = assess(part, pair, samples, dots);
      if (grade.reason || grade.minGap === null || grade.minGap < pair.gap ||
        grade.coverage < ref.coverage - .022 || grade.error > ref.error + .03 ||
        grade.worst > Math.max(1.25, ref.worst + .21) || isolatedCount(dots) > alone ||
        landmarks.some((p, i) => distance(p, dots) > limits[i]!)) continue;
      const delta = rhythm(dots) - beat;
      if (delta > .018) continue;
      const matched = kind === 'rings' || (kind === 'direction' && shape.lines.length >= 2) ||
        (kind === 'contour' && shape.arcs.length > 0);
      const cost = grade.error - ref.error + .65 * delta + .025 * (grade.worst - ref.worst)
        - (matched ? .018 : 0) - (shape.axes.length ? .01 : 0);
      if (cost >= best) continue;
      best = cost;
      winner = { ...base, dots, after, grade, layout: 'shape-' + kind, roles: dots.map(p => p.fixed ? 'primary' : 'fill') };
    }
    return winner;
  };
}
