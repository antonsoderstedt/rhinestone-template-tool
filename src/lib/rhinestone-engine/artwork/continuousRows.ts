import { builder, evenCore } from './shapeRows';
import { neighbours, rhythm } from './guidedRows';
import { type Part, dist } from './partMap';
import { snap } from './pathRows';
import { sampleField } from './regionField';
import { analyseShape, frame, type Axis } from './shapeAnalysis';
import { assess, probes, type Dot, type Pair } from './sizeQuality';
import { localRegions } from './localRegions';
import { isolatedCount } from './composition';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
type Span = { a: number; b: number; c: number; bend: number; jitter: number; cost: number };
const pitch = (a: Dot, b: Dot) => (a.size.pitchMm + b.size.pitchMm) / 2;

// Pair incoming and outgoing edges once at each centre. Several directions
// may cross at one stone but a branch cannot claim the same incoming edge.
export function spans(dots: Dot[], near: ReturnType<typeof neighbours>) {
  const index = new Map(dots.map((p, i) => [p, i]));
  const result: Span[] = [];
  dots.forEach((p, b) => {
    const links = near(p).filter(q => q !== p).map(q => {
      const d = dist(p, q);
      return { i: index.get(q)!, dx: (q.x - p.x) / d, dy: (q.y - p.y) / d, step: d / pitch(p, q) };
    }).filter(q => q.step <= 1.28);
    const candidates: Span[] = [];
    for (const u of links) for (const v of links) {
      if (u.i >= v.i) continue;
      const bend = 1 + u.dx * v.dx + u.dy * v.dy;
      const jitter = Math.abs(u.step - v.step);
      if (bend > .105 || jitter > .23) continue;
      candidates.push({ a: u.i, b, c: v.i, bend, jitter, cost: 2 * bend + jitter + .15 * Math.abs(u.step + v.step - 2) });
    }
    const used = new Set<number>();
    for (const span of candidates.sort((a, b) => a.cost - b.cost)) {
      if (used.has(span.a) || used.has(span.c)) continue;
      used.add(span.a);
      used.add(span.c);
      result.push(span);
    }
  });
  return result;
}

// Three consecutive turns define a five-stone window. Overlapping windows
// extend the same run. Count each stone only once, including at crossings.
export function rowContinuity(dots: Dot[]) {
  const next = new Map<number, number>();
  const edge = (a: number, b: number) => a * dots.length + b;
  const good = spans(dots, neighbours(dots)).filter(t =>
    t.bend <= 1 - Math.cos(Math.PI / 15) && t.jitter <= .10);
  for (const { a, b, c } of good) {
    next.set(edge(a, b), c);
    next.set(edge(c, b), a);
  }
  const members = new Set<number>();
  const runs: number[][] = [];
  for (const { a, b, c } of good) {
    const first = next.get(edge(b, a)), last = next.get(edge(b, c));
    if (first === undefined || last === undefined) continue;
    const run = [first, a, b, c, last];
    runs.push(run);
    for (const i of run) members.add(i);
  }
  const n = Math.max(1, dots.length);
  return { runs, fraction: members.size / n, density: runs.length / n };
}

function reflections(dots: Dot[], axis: Axis, tolerance: number) {
  const basis = frame(axis);
  const near = neighbours(dots);
  const index = new Map(dots.map((p, i) => [p, i]));
  const mates = dots.map(p => {
    const v = basis.local(p), q = basis.world(v.x, -v.y);
    const match = near(q).find(r => p.size.id === r.size.id && dist(q, r) < tolerance);
    return match ? index.get(match)! : -1;
  });
  return { mates, basis };
}

function partners(dots: Dot[], axis?: Axis) {
  if (!axis) return;
  const mirror = reflections(dots, axis, .006);
  return mirror.mates.every(i => i >= 0) ? mirror : undefined;
}

// Pull a centre towards the size-weighted midpoint of its neighbours.
// Share the correction over the whole triple, with more weight on
// established chains. Do not straighten the outer rim or an eye contour.
function settle(part: Part, initial: Dot[], axis?: Axis) {
  const fixed = initial.map(p => p.fixed || sampleField(part.field, p.x, p.y) < .8 * p.size.pitchMm);
  const mirror = partners(initial, axis);
  let dots = initial;
  const trials: Dot[][] = [];
  for (let pass = 0; pass < 8; pass++) {
    const near = neighbours(dots);
    const triples = spans(dots, near);
    const delta = dots.map(() => ({ x: 0, y: 0, weight: 0 }));
    const degree = new Set<number>();
    const edge = (i: number, j: number) => i * dots.length + j;
    for (const { a, b, c } of triples) {
      degree.add(edge(b, a));
      degree.add(edge(b, c));
    }
    for (const { a, b, c, cost } of triples) {
      const u = dots[a]!, v = dots[b]!, w = dots[c]!;
      const t = pitch(u, v) / (pitch(u, v) + pitch(v, w));
      const x = u.x + t * (w.x - u.x) - v.x, y = u.y + t * (w.y - u.y) - v.y;
      const links = Number(degree.has(edge(a, b))) + Number(degree.has(edge(c, b)));
      const weight = (.5 + links) / (1 + 4 * cost);
      const add = (i: number, amount: number) => {
        const d = delta[i]!;
        d.x += weight * amount * x;
        d.y += weight * amount * y;
        d.weight += weight * Math.abs(amount);
      };
      add(a, t - 1);
      add(b, 1);
      add(c, -t);
    }
    // Keep the original spacing as a weak spring. This restrains drift at
    // the outer ends of short rows and keeps neighbouring rows in contact.
    dots.forEach((p, i) => {
      const d = delta[i]!;
      d.x += 1.4 * (initial[i]!.x - p.x);
      d.y += 1.4 * (initial[i]!.y - p.y);
      d.weight += 1.4;
    });
    const moves = dots.map((p, i) => {
      const d = delta[i]!;
      const scale = fixed[i] ? 0 : .72 / Math.max(1, d.weight);
      const x = d.x * scale, y = d.y * scale;
      let limit = Math.min(1, .055 * p.size.pitchMm / (Math.hypot(x, y) || 1));
      for (const q of near(p)) {
        if (p === q) continue;
        const length = dist(p, q);
        const closing = (x * (q.x - p.x) + y * (q.y - p.y)) / length;
        const min = (p.size.minCentreDistanceMm + q.size.minCentreDistanceMm) / 2;
        if (closing > 0) limit = Math.min(limit, Math.max(0, length - min - .003) / (2 * closing));
      }
      return { x: x * limit, y: y * limit };
    });
    const updated = dots.slice();
    dots.forEach((p, i) => {
      const j = mirror?.mates[i] ?? i;
      if (i > j || fixed[i] || fixed[j]) return;
      const m = moves[i]!;
      let pos = { x: p.x + m.x, y: p.y + m.y };
      if (mirror) {
        const v = mirror.basis.local(pos);
        pos = mirror.basis.world(v.x, i === j ? 0 : v.y);
        if (i !== j) updated[j] = { ...dots[j]!, ...snap(mirror.basis.world(v.x, -v.y)) };
      }
      updated[i] = { ...p, ...snap(pos) };
    });
    dots = updated;
    if (pass === 0 || pass === 2 || pass === 7) trials.push(dots);
  }
  return trials;
}

// Bridge a conspicuous axis column with staggered cross rows. Match the
// pitch to the two rim anchors and preserve every stone outside the strip.
function bridges(part: Part, base: Choice, axis?: Axis) {
  const options: Dot[][] = [];
  if (!axis || base.layout !== 'regions' || part.holes.length || (base.after.large && base.after.small)) return options;
  if (!partners(base.dots, axis)) return options;
  const { local, world } = frame(axis);
  const size = base.dots[0]!.size;
  const centre = base.dots.map(local).filter(p => Math.abs(p.y) < .005).map(p => p.x);
  if (centre.length < 6) return options;
  const start = Math.min(...centre), length = Math.max(...centre) - start;
  const rows = 2 * Math.floor(length / (Math.sqrt(3) * (size.minCentreDistanceMm + .01)));
  if (rows < 6 || rows > 120) return options;
  const spacing = length / rows;
  for (const width of [1.35, 2.25, 3.15]) {
    const b = builder(part, size, axis, true);
    for (const p of base.dots) {
      const q = local(p);
      if (q.y < -.005) continue;
      if (p.fixed || Math.abs(q.y) > width * size.pitchMm || q.x <= start || q.x >= start + length)
        b.place(p, p.fixed);
    }
    for (let i = 1; i < rows; i++) {
      for (let j = (i % 2) / 2; j < width + .5; j++) {
        const p = world(start + spacing * i, j * size.pitchMm);
        if (sampleField(part.field, p.x, p.y) >= size.pitchMm) b.place(p);
      }
    }
    if (b.dots.length === base.dots.length && base.dots.every(p => !p.fixed ||
      b.dots.some(q => q.fixed && q.x === p.x && q.y === p.y)))
      options.push(evenCore(b.dots, axis));
  }
  return options;
}

function measure(part: Part, pitch: number) {
  const regions = localRegions(part, pitch);
  if (regions) return regions;
  const shape = analyseShape(part.field, pitch);
  if (!shape || shape.round) return;
  return { shape, samples: probes(part, pitch), seams: [] };
}

export function continuousPlanner(pair: Pair) {
  const cache = new Map<Dot[], Choice>();
  const geometry = new Map<Part, ReturnType<typeof measure>>();
  return (part: Part, base: Choice): Choice => {
    if (part.role !== 'fill' || part.field.mask.length > 1200000 || part.holes.length > 12 ||
      base.method === 'locked' || base.dots.some(p => p.lockId !== undefined) ||
      base.layout === 'shape-rings' || base.layout === 'shape-direction' ||
      base.dots.length < 36 || base.dots.length > 1800) return base;
    if (cache.has(base.dots)) return cache.get(base.dots)!;
    if (!geometry.has(part)) geometry.set(part, measure(part, pair.small.pitchMm));
    const plan = geometry.get(part);
    if (!plan) return base;
    const ref = assess(part, pair, plan.samples, base.dots);
    const seam = plan.seams.length ? assess(part, pair, plan.seams, base.dots) : undefined;
    const original = rowContinuity(base.dots);
    const beat = rhythm(base.dots), alone = isolatedCount(base.dots);
    let winner = base, best = 0;
    const axis = plan.shape.axes[0];
    // Partial symmetry also matters when only some rows have partners.
    const matches = (dots: Dot[]) => axis ? reflections(dots, axis, .06).mates.filter(k => k >= 0).length : 0;
    const matched = matches(base.dots);
    const trials = settle(part, base.dots, axis);
    const ordinary = trials.length;
    for (const alt of bridges(part, base, axis)) trials.push(settle(part, alt, axis).at(-1)!);
    for (const [i, dots] of trials.entries()) {
      if (part.holes.length && dots.some((p, k) => p !== base.dots[k] &&
        sampleField(part.field, p.x, p.y) < .6 * p.size.pitchMm)) continue;
      const next = rowContinuity(dots);
      if (next.fraction < original.fraction || next.density <= original.density) continue;
      const improvement = beat - rhythm(dots);
      if (improvement <= 0 || isolatedCount(dots) > alone) continue;
      const grade = assess(part, pair, plan.samples, dots);
      if (grade.reason || grade.minGap === null || grade.minGap < pair.gap ||
        grade.coverage < ref.coverage - .004 || grade.error > ref.error + .007 ||
        grade.worst > ref.worst + .06) continue;
      let penalty = grade.error - ref.error;
      if (seam) {
        const join = assess(part, pair, plan.seams, dots);
        if (join.coverage < seam.coverage - .006 || join.worst > seam.worst + .06) continue;
        penalty += join.error - seam.error;
      }
      const score = next.fraction - original.fraction + .3 * (next.density - original.density) +
        2 * improvement - penalty;
      if (score <= best || matches(dots) < matched) continue;
      best = score;
      const bridge = i >= ordinary;
      winner = { ...base, dots, grade, layout: bridge ? 'continuous-bridge' : 'continuous',
        roles: bridge ? dots.map(p => p.fixed ? 'primary' : 'fill') : base.roles };
    }
    cache.set(base.dots, winner);
    return winner;
  };
}
