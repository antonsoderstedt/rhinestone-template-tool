import type { Point } from '../types/index';
import { type Part, dist, sampler, unit } from './partMap';
import { snap } from './pathRows';
import { type Pair, type Dot, type Spec, assess, counts, probes } from './sizeQuality';
import { neighbours, rhythm } from './guidedRows';
import { rowContinuity, spans } from './continuousRows';
import { isolatedCount } from './composition';
import { analyseShape, boundary, frame, type Axis, type ShapeAnalysis } from './shapeAnalysis';
import { builder, evenCore } from './shapeRows';
import { type ContourLoop, extractContours } from './contours';
import { sampleField } from './regionField';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import type { Design } from './design';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
const step = (a: Dot, b: Dot) => (a.size.pitchMm + b.size.pitchMm) / 2;

// Follow four consecutive turns, allowing sustained curvature but rejecting
// sudden changes in the signed turn. Store each six-stone window only once.
export function flowingRows(dots: Dot[]) {
  const edges = new Map<number, number>();
  const key = (i: number, j: number) => i * dots.length + j;
  const links = spans(dots, neighbours(dots));
  for (const { a, b, c, jitter } of links) {
    if (jitter > .105) continue;
    edges.set(key(a, b), c);
    edges.set(key(c, b), a);
  }
  const members = new Set<number>(), runs: number[][] = [];
  for (const edge of edges.keys()) {
    let a = Math.floor(edge / dots.length), b = edge % dots.length;
    const run = [a, b];
    let last: number | undefined;
    while (run.length < 6) {
      const c = edges.get(key(a, b));
      if (c === undefined || run.includes(c)) break;
      const u = unit(dots[a]!, dots[b]!), v = unit(dots[b]!, dots[c]!);
      const turn = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
      if (last !== undefined && Math.abs(turn - last) > .24) break;
      run.push(c);
      last = turn;
      a = b;
      b = c;
    }
    if (run.length < 6 || run[0]! > b) continue;
    runs.push(run);
    for (const i of run) members.add(i);
  }
  return { runs, fraction: members.size / Math.max(1, dots.length) };
}

// Preserve the curve by sliding along its tangent, rather than pulling
// towards the chord. Weight the entrance to a long run more than a spur.
function slide(initial: Dot[], axis?: Axis, passes = 4) {
  const basis = axis && frame(axis);
  const index = new Map(initial.map((p, i) => [p, i]));
  const lookup = neighbours(initial);
  const mates = basis && initial.map(p => {
    const v = basis.local(p), q = basis.world(v.x, -v.y);
    const match = lookup(q).find(r => p.size.id === r.size.id && dist(q, r) < .006);
    return match && index.get(match);
  });
  const symmetric = mates?.every(i => i !== undefined);
  let dots = initial;
  for (let pass = 0; pass < passes; pass++) {
    const near = neighbours(dots);
    const force = dots.map(() => ({ x: 0, y: 0, w: 0 }));
    const rows = flowingRows(dots);
    const support = new Set(rows.runs.flat());
    for (const { a, b, c, jitter } of spans(dots, near)) {
      if (jitter > .18) continue;
      const p = dots[a]!, q = dots[b]!, r = dots[c]!;
      const u = step(p, q), v = step(q, r);
      const shift = (dist(q, r) * u - dist(p, q) * v) / (u + v);
      const t = unit(p, r), f = force[b]!;
      const weight = support.has(a) && support.has(c) ? 2 : 1;
      f.x += weight * t.x * shift;
      f.y += weight * t.y * shift;
      f.w += weight;
    }
    const next = dots.slice();
    dots.forEach((p, i) => {
      const j = symmetric ? mates![i]! : i;
      const f = force[i]!;
      if (i > j || p.fixed || dots[j]!.fixed || !f.w) return;
      let scale = .8 / f.w;
      for (const q of near(p)) {
        if (p === q) continue;
        const d = dist(p, q);
        const closing = (f.x * (q.x - p.x) + f.y * (q.y - p.y)) / d;
        const min = (p.size.minCentreDistanceMm + q.size.minCentreDistanceMm) / 2;
        if (closing > 0) scale = Math.min(scale, Math.max(0, d - min - .003) / (2 * closing));
      }
      let pos = { x: p.x + scale * f.x, y: p.y + scale * f.y };
      if (symmetric && basis) {
        const v = basis.local(pos);
        if (i === j) pos = basis.world(v.x, 0);
        else next[j] = { ...dots[j]!, ...snap(basis.world(v.x, -v.y)) };
      }
      next[i] = { ...p, ...snap(pos) };
    });
    dots = next;
  }
  return dots;
}

// Adjust arc parameters until chord distances agree. At a tight turn
// equal distances along the path would put the holes too close together.
function course(loop: ContourLoop, axis: Axis | undefined, target: number, min: number) {
  const { points, corners } = boundary(loop, target);
  const basis = axis && frame(axis);
  const path: Point[] = [], split: number[] = [];
  points.forEach((p, i) => {
    if (corners.includes(i) && (!basis || Math.abs(basis.local(p).y) > target * .55)) split.push(path.length);
    path.push(p);
    if (!basis) return;
    const a = basis.local(p), b = basis.local(points[(i + 1) % points.length]!);
    if ((a.y >= 0) !== (b.y >= 0)) {
      split.push(path.length);
      path.push(basis.world(a.x + (b.x - a.x) * a.y / (a.y - b.y), 0));
    }
  });
  if (!split.length) split.push(0);
  const result: Point[] = [];
  split.forEach((start, i) => {
    const end = split[i + 1] ?? split[0]! + path.length;
    const span = sampler(Array.from({ length: end - start + 1 }, (_, j) => path[(start + j) % path.length]!));
    if (basis && basis.local(span.at(span.length / 2)).y < 0) return;
    const n = Math.min(Math.floor(span.length / min), Math.round(span.length / target));
    for (let count = n; count >= Math.max(1, n - 2); count--) {
      let arc = Array.from({ length: count + 1 }, (_, j) => span.length * j / count);
      for (let k = 0; k < 5; k++) {
        const p = arc.map(span.at);
        arc = arc.map((s, j) => j === 0 || j === count ? s :
          s + .42 * (dist(p[j]!, p[j + 1]!) - dist(p[j - 1]!, p[j]!)));
      }
      const row = arc.map(span.at);
      if (row.some((p, j) => j > 0 && dist(row[j - 1]!, p) < min)) continue;
      result.push(...row);
      return;
    }
  });
  return result;
}

type Plan = { name: string; dots: Dot[] };
// Pull the first interior row towards exposed pockets between the
// perimeter and the core. Matched halves share one displacement.
export function blend(dots: Dot[], strip: Point[], axis?: Axis) {
  const basis = axis && frame(axis);
  const near = neighbours(dots);
  const index = new Map(dots.map((p, i) => [p, i]));
  const shifts = dots.map(() => ({ x: 0, y: 0, w: 0 }));
  for (const p of strip) {
    const nearby = near(p);
    const loss = nearby.reduce((d, r) => Math.min(d, dist(p, r) / r.size.pitchMm), 1) - .61;
    if (loss <= 0) continue;
    for (const q of nearby) {
      if (q.fixed) continue;
      const d = dist(p, q) / q.size.pitchMm;
      if (d < .61 || d > 1) continue;
      const w = loss * (1 - d);
      const f = shifts[index.get(q)!]!;
      f.x += (p.x - q.x) * w;
      f.y += (p.y - q.y) * w;
      f.w += w;
    }
  }
  const result = dots.slice();
  dots.forEach((p, i) => {
    const f = shifts[i]!;
    if (p.fixed || !f.w) return;
    let scale = .13 / (.05 + f.w);
    for (const q of near(p)) {
      if (q === p) continue;
      const d = dist(p, q);
      const approach = (f.x * (q.x - p.x) + f.y * (q.y - p.y)) / d;
      if (approach <= 0) continue;
      const min = (p.size.minCentreDistanceMm + q.size.minCentreDistanceMm) / 2;
      scale = Math.min(scale, Math.max(0, d - min - .003) / (2 * approach));
    }
    const moved = { x: p.x + f.x * scale, y: p.y + f.y * scale };
    if (basis) {
      const v = basis.local(p), opposite = basis.world(v.x, -v.y);
      const mate = near(opposite).find(q => q.size.id === p.size.id && dist(q, opposite) < .006);
      if (mate) {
        const j = index.get(mate)!;
        if (j < i || mate.fixed) return;
        const u = basis.local(moved);
        if (j !== i) result[j] = { ...mate, ...snap(basis.world(u.x, -u.y)) };
        else Object.assign(moved, basis.world(u.x, 0));
      }
    }
    result[i] = { ...p, ...snap(moved) };
  });
  return result;
}

function candidates(part: Part, base: Choice, shape: ShapeAnalysis, pair: Pair, design: Design, strip: Point[]) {
  const axis = shape.axes[0];
  const result: Plan[] = [{ name: 'flow-slide', dots: slide(base.dots, axis) }];
  const blended = blend(base.dots, strip, axis);
  result.push({ name: 'flow-blend', dots: blended }, { name: 'flow-ease', dots: slide(blended, axis, 1) });
  if (part.holes.length || !shape.arcs.length) return result;
  const main = base.after.large ? pair.large : pair.small;
  const mixed = base.after.small && base.after.large;
  const pitch = (s: Spec) => design === 'coverage' ? s.minCentreDistanceMm + .04 :
    s.pitchMm * (design === 'elegant' ? 1.14 : 1);
  const cache = new Map<number, ContourLoop[]>();
  const limit = Math.min(42, Math.floor(16000000 / part.field.mask.length));
  function build(name: string, band: (i: number) => Spec, ratio: number) {
    const b = builder(part, main, axis);
    let offset = band(0).holeDiameterMm / 2;
    for (let i = 0; offset < part.peak.radius; i++) {
      if (!cache.has(offset)) {
        if (cache.size >= limit) return;
        cache.set(offset, extractContours(part.field, offset));
      }
      const loops = cache.get(offset)!;
      if (loops.length > 24) return;
      const size = band(i), next = band(i + 1);
      for (const loop of loops) {
        const row = course(loop, axis, pitch(size), size.minCentreDistanceMm + .004);
        if (!i) for (const tip of shape.tips) {
          const anchor = base.dots.reduce((a, p) => dist(p, tip) < dist(a, tip) ? p : a);
          if (anchor.size.id === size.id && dist(anchor, tip) < .85 * pitch(size)) b.place(anchor, true, size);
        }
        for (const p of row) b.place(p, i === 0, size);
      }
      offset += Math.max((pitch(size) + pitch(next)) * ratio / 2,
        (size.minCentreDistanceMm + next.minCentreDistanceMm) / 2 + .03);
    }
    b.place(part.peak);
    const dots = evenCore(b.dots, axis, 2);
    result.push({ name, dots: slide(dots, axis, 2) });
  }
  if (mixed) {
    build('flow-rim', i => i === 0 ? pair.small : main, 1);
    build('flow-band', i => i === 1 ? pair.small : main, .98);
    build('flow-double', i => i < 2 ? pair.small : main, 1);
  } else {
    build('flow-curve', () => main, 1);
    build('flow-close', () => main, .97);
  }
  return result;
}

// A small accent is deliberate when it belongs to a run of its own
// size. Penalise fragments without requiring both sizes in every region.
function fragments(dots: Dot[]) {
  const near = neighbours(dots);
  return dots.filter(p => near(p).filter(q => p !== q && p.size.id === q.size.id &&
    dist(p, q) <= 1.28 * p.size.pitchMm).length < 2).length / dots.length;
}

export function flowPlanner(pair: Pair, design: Design) {
  const cache = new Map<Dot[], Choice>();
  const geometry = new Map<Part, ShapeAnalysis | undefined>();
  return (part: Part, base: Choice): Choice => {
    if (part.role !== 'fill' || part.field.mask.length > 1800000 || base.dots.length < 24 ||
      base.dots.length > 2100 || base.method === 'locked' || base.dots.some(p => p.lockId !== undefined) ||
      base.layout === 'shape-rings' || base.layout === 'shape-direction') return base;
    if (cache.has(base.dots)) return cache.get(base.dots)!;
    if (!geometry.has(part)) geometry.set(part, analyseShape(part.field, pair.small.pitchMm));
    const shape = geometry.get(part);
    if (!shape || shape.round) return base;
    const axis = shape.axes[0], basis = axis && frame(axis);
    const samples = probes(part, pair.small.pitchMm);
    const size = base.after.large ? pair.large : pair.small;
    const transition = samples.filter(p => {
      const d = sampleField(part.field, p.x, p.y) / size.pitchMm;
      return d >= .7 && d <= 1.85;
    });
    if (!transition.length) return base;
    const measure = (dots: Dot[]) => {
      const near = neighbours(dots);
      const mirrors = basis ? dots.filter(p => {
        const v = basis.local(p), q = basis.world(v.x, -v.y);
        return near(q).some(r => p.size.id === r.size.id && dist(q, r) < .06);
      }).length / dots.length : 0;
      const flow = flowingRows(dots);
      const mixed = base.after.large && base.after.small;
      return {
        grade: assess(part, pair, samples, dots), rim: assess(part, pair, transition, dots),
        beat: rhythm(dots), alone: isolatedCount(dots), mirrors,
        fragments: mixed ? fragments(dots) : 0, flow: flow.fraction, runs: flow.runs.length / dots.length,
        straight: rowContinuity(dots).fraction,
        area: dots.reduce((s, p) => s + p.size.visible ** 2, 0)
      };
    };
    const ref = measure(base.dots);
    const details = [...shape.tips, ...shape.notches];
    const distance = (p: Point, dots: Dot[]) => dots.reduce((v, q) => Math.min(v, dist(p, q) / q.size.pitchMm), Infinity);
    const limits = details.map(p => Math.max(.58, distance(p, base.dots) + .08));
    let winner = base, best = 0;
    for (const { name, dots } of candidates(part, base, shape, pair, design, transition)) {
      const after = counts(dots, pair);
      if (!!after.small !== !!base.after.small || !!after.large !== !!base.after.large) continue;
      if (details.some((p, i) => distance(p, dots) > limits[i]!)) continue;
      if (part.holes.length && dots.some((p, i) => p !== base.dots[i] &&
        sampleField(part.field, p.x, p.y) < .6 * p.size.pitchMm)) continue;
      const m = measure(dots);
      const { grade, rim } = m;
      const ratio = m.area / ref.area;
      if (grade.reason || grade.minGap === null || grade.minGap < pair.gap || m.alone > ref.alone ||
        m.mirrors < ref.mirrors || ratio < (design === 'coverage' ? .99 : .94) ||
        (design === 'elegant' && ratio > 1.05) || grade.coverage < ref.grade.coverage - .008 ||
        grade.worst > ref.grade.worst + .08 || grade.error > ref.grade.error + .012 ||
        rim.worst > ref.rim.worst + .06 || rim.coverage < ref.rim.coverage - .004 ||
        m.beat > ref.beat + .005 || m.flow < ref.flow || m.straight < ref.straight - .02 ||
        m.fragments > ref.fragments + .01) continue;
      const score = m.flow - ref.flow + .14 * (m.runs - ref.runs) + .3 * (m.straight - ref.straight) +
        2 * (ref.beat - m.beat) + (ref.grade.error - grade.error) + 2 * (ref.rim.error - rim.error) +
        .12 * (ref.rim.worst - rim.worst) + .45 * (ref.fragments - m.fragments);
      if (score <= best + .0001) continue;
      best = score;
      winner = { ...base, dots, after, grade, layout: name, roles: name === 'flow-slide' ? base.roles :
        dots.map(p => p.fixed ? 'primary' : 'fill') };
    }
    cache.set(base.dots, winner);
    return winner;
  };
}
