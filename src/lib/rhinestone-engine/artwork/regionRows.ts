import type { Point } from '../types/index';
import type { Design } from './design';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import { type Part, dist } from './partMap';
import { frame } from './shapeAnalysis';
import { builder, evenCore } from './shapeRows';
import { localRegions, type LocalRegions } from './localRegions';
import { sampleField } from './regionField';
import { assess, counts, type Dot, type Pair, type Spec } from './sizeQuality';
import { rhythm } from './guidedRows';
import { isolatedCount } from './composition';
import { StoneIndex } from '../quality/artworkQuality';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
const depth = (part: Part, p: Point) => sampleField(part.field, p.x, p.y);

// Preserve the perimeter, the rims of openings and the existing tip
// anchors. Reconcile the two halves before packing either interior.
export function regionCandidate(part: Part, plan: LocalRegions, base: Dot[], size: Spec,
  design: Design, phase: number) {
  const axis = plan.shape.axes[0], basis = axis && frame(axis);
  const b = builder(part, size, axis, true);
  const pitch = size.pitchMm;
  const step = design === 'coverage' ? size.minCentreDistanceMm + .025 :
    pitch * (design === 'elegant' ? 1.15 : 1);
  const keepCore = phase >= 4;
  const sign = phase % 2 ? -1 : 1;
  const side = (p: Point) => basis ? sign * basis.local(p).y : 1;
  const edge = base.filter(p => depth(part, p) < .73 * p.size.pitchMm);
  const details = [...plan.shape.tips, ...plan.shape.notches];
  const distance = (p: Point) => details.reduce((v, q) => Math.min(v, dist(p, q)), Infinity);
  const ordered = edge.map(p => ({ p, priority: distance(p) - (side(p) >= 0 ? pitch : 0) }))
    .sort((a, b) => a.priority - b.priority);
  for (const { p } of ordered) {
    if (basis) {
      const q = basis.local(p);
      if (Math.abs(q.y) < .501 * p.size.minCentreDistanceMm) {
        b.place(basis.world(q.x, 0), true, p.size);
        continue;
      }
    }
    b.place(p, true, p.size);
  }

  // A shared row across the junction prevents the opposing half-grids
  // from leaving a channel or squeezing two centres onto the mirror.
  if (keepCore) {
    // When the core already has good rows, reuse its half-plan. The
    // projections are still fitted independently and meet a common rim.
    for (const p of base) {
      if (plan.zoneOf(p) !== 0 || depth(part, p) < .73 * p.size.pitchMm) continue;
      if (basis && Math.abs(side(p)) < .501 * p.size.minCentreDistanceMm) {
        b.place(basis.world(basis.local(p).x, 0), false, p.size);
      } else if (side(p) >= 0) b.place(p, false, p.size);
    }
  }
  if (basis) {
    const limits = plan.shape.points.map(p => basis.local(p).x);
    const lo = Math.min(...limits), hi = Math.max(...limits);
    for (let x = step * (Math.ceil(lo / step) + (phase >= 2 ? .5 : 0)); x < hi; x += step) {
      const p = basis.world(x, 0);
      if (depth(part, p) > .85 * pitch) b.place(p);
    }
  }

  // Start far from the seams. The rows from both sides compete for the
  // same space only after the stable interiors have been placed.
  const seamIndex = new StoneIndex(plan.seams, pitch);
  const queue: { p: Point; clearance: number }[] = [];
  for (const zone of plan.zones) {
    if (keepCore && zone.id === 0) continue;
    const { world } = frame(zone);
    const dy = step * Math.sqrt(.75);
    const nx = Math.ceil(zone.reach.x / step) + 1, ny = Math.ceil(zone.reach.y / dy) + 1;
    if (nx * ny > 4000) return [];
    for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
      const x = step * (i + ((j + (phase >> 1)) & 1) / 2);
      const p = world(x, dy * (j + (phase % 2 ? .33 : 0)));
      if (side(p) < 0 || depth(part, p) < pitch || plan.zoneOf(p) !== zone.id) continue;
      const clearance = seamIndex.nearest(p.x, p.y, 2 * pitch);
      queue.push({ p, clearance: Math.min(2 * pitch, clearance) });
    }
  }
  queue.sort((a, b) => b.clearance - a.clearance);
  for (const { p } of queue) b.place(p);

  // Revisit unfilled pockets along the seams and between the last row
  // and a fixed rim. Every insertion passes the same paired collision test.
  const accent = base.find(p => p.size.holeDiameterMm < size.holeDiameterMm)?.size;
  const near = new StoneIndex(b.dots, pitch);
  const empty: { p: Point; gap: number }[] = [];
  for (const p of plan.samples) {
    if (side(p) < 0 || depth(part, p) < .74 * pitch) continue;
    const gap = near.nearest(p.x, p.y, pitch * 1.5);
    if (gap >= (accent ?? size).minCentreDistanceMm) empty.push({ p, gap: Math.min(2 * pitch, gap) });
  }
  empty.sort((a, b) => b.gap - a.gap);
  for (const { p } of empty) b.place(p);
  // Only a piece already using both sizes can use the smaller stone
  // to bridge a pocket left between two differently oriented grids.
  if (accent) for (const { p } of empty) b.place(p, false, accent);
  return evenCore(b.dots, axis, plan.openings.length ? 1 : 3);
}

function detailDistance(p: Point, dots: Dot[]) {
  return dots.reduce((best, q) => Math.min(best, dist(p, q) / q.size.pitchMm), Infinity);
}

export function regionPlanner(pair: Pair, design: Design) {
  const measured = new Map<Part, LocalRegions | undefined>();
  const cache = new Map<Dot[], Choice>();
  return (part: Part, base: Choice): Choice => {
    if (base.method === 'locked' || base.dots.some(p => p.lockId !== undefined) ||
      base.dots.length < 36 || base.dots.length > 1800) return base;
    if (cache.has(base.dots)) return cache.get(base.dots)!;
    if (!measured.has(part)) measured.set(part, localRegions(part, pair.small.pitchMm));
    const plan = measured.get(part);
    if (!plan) return base;
    const size = base.after.large ? pair.large : pair.small;
    const details = [...plan.shape.tips, ...plan.shape.notches];
    const limits = details.map(p => Math.max(.58, detailDistance(p, base.dots) + .11));
    const openings = plan.openings.flat();
    const guard = openings.length ? new StoneIndex(openings, size.pitchMm) : undefined;
    const rim = openings.filter((_, i) => i % 4 === 0);
    const rimLimits = rim.map(p => Math.max(.84, detailDistance(p, base.dots) + .16));
    const axis = plan.shape.axes[0];
    const matched = axis && frame(axis);
    const symmetryGain = matched && base.dots.some(p => {
      const q = matched.local(p);
      const opposite = matched.world(q.x, -q.y);
      return !base.dots.some(b => b.size.id === p.size.id && dist(b, opposite) < .06);
    });
    const ref = assess(part, pair, plan.samples, base.dots);
    const seam = assess(part, pair, plan.seams, base.dots);
    const beat = rhythm(base.dots), alone = isolatedCount(base.dots);
    const area = (dots: Dot[]) => dots.reduce((sum, p) => sum + p.size.visible ** 2, 0);
    const visible = area(base.dots);
    let winner = base, best = 0;
    for (let phase = 0; phase < 8; phase++) {
      const dots = regionCandidate(part, plan, base.dots, size, design, phase);
      const after = counts(dots, pair);
      if (!!after.small !== !!base.after.small || !!after.large !== !!base.after.large) continue;
      const ratio = area(dots) / visible;
      if (ratio < (design === 'coverage' ? .97 : .91) || (design === 'elegant' && ratio > 1.06)) continue;
      if (details.some((p, i) => detailDistance(p, dots) > limits[i]!)) continue;
      if (guard && dots.some(p => guard.nearest(p.x, p.y, size.pitchMm) < p.size.visible / 2 - part.field.cell)) continue;
      if (rim.some((p, i) => detailDistance(p, dots) > rimLimits[i]!)) continue;
      const grade = assess(part, pair, plan.samples, dots);
      if (grade.reason || grade.minGap === null || grade.minGap < pair.gap || grade.coverage < ref.coverage - .02 ||
        grade.worst > Math.max(1.31, ref.worst + .18) || grade.error > ref.error + .03 || isolatedCount(dots) > alone) continue;
      const join = assess(part, pair, plan.seams, dots);
      if (join.worst > Math.max(1.26, seam.worst + .11) || join.coverage < seam.coverage - .025) continue;
      const delta = rhythm(dots) - beat;
      if (delta > .026) continue;
      const score = grade.error - ref.error + .55 * delta + .24 * (join.error - seam.error) +
        .025 * (join.worst - seam.worst) - (symmetryGain ? .018 : 0);
      if (score >= best) continue;
      best = score;
      winner = { ...base, dots, after, grade, layout: 'regions', roles: dots.map(p => p.fixed ? 'primary' : 'fill') };
    }
    cache.set(base.dots, winner);
    return winner;
  };
}
