import { fittedLayouts } from './fittedRows';
import { dist, type Part } from './partMap';
import { type Pair, type Dot, type Spec, counts, probes, assess } from './sizeQuality';
import { neighbours, rhythm } from './guidedRows';
import { flowingRows } from './flowRows';
import { isolatedCount } from './composition';
import { analyseShape, frame, type ShapeAnalysis } from './shapeAnalysis';
import { shapeRows, builder } from './shapeRows';
import type { CompositionRole } from './scenePlan';
import type { SizeChoice } from './sizeCandidates';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
type Trial = { kind: string; dots: Dot[] };

// The light between visible stones is independent of the cutter's hole allowance.
// Cap missing neighbours at one additional pitch in the scoring penalty.
export function visualSpacing(dots: Dot[], target: number) {
  const near = neighbours(dots);
  let sum = 0, deviation = 0;
  for (const p of dots) {
    let least = Infinity;
    for (const q of near(p)) if (p !== q) {
      least = Math.min(least, dist(p, q) - (p.size.visible + q.size.visible) / 2);
    }
    if (!Number.isFinite(least)) least = target + p.size.pitchMm;
    sum += least;
    deviation += Math.min(p.size.pitchMm, Math.abs(least - target));
  }
  return { mean: sum / Math.max(1, dots.length), deviation: deviation / Math.max(1, dots.length) };
}

function spaced(s: Spec, gap: number) {
  return { ...s, pitchMm: Math.max(s.minCentreDistanceMm + .01, s.visible + gap) };
}

// Reuse the fitted contour as an anchor. A diagonal square lattice and a
// staggered lattice both reflect exactly about the first local axis.
function interior(part: Part, shape: ShapeAnalysis, core: Spec, edge: Dot[], diagonal: boolean, offset = 0) {
  const axis = shape.axes[0];
  const basis = frame(axis ?? { origin: shape.origin, angle: shape.direction });
  const b = builder(part, core, axis);
  for (const p of edge) if (p.fixed && (!axis || basis.local(p).y >= -.001)) b.place(p, true, p.size);
  const local = shape.points.map(basis.local);
  const dx = core.pitchMm * (diagonal ? Math.SQRT1_2 : Math.sqrt(.75));
  const dy = core.pitchMm * (diagonal ? Math.SQRT2 : 1);
  const nx = Math.ceil(Math.max(...local.map(p => Math.abs(p.x))) / dx);
  const ny = Math.ceil(Math.max(...local.map(p => Math.abs(p.y))) / dy);
  if ((2 * nx + 1) * (2 * ny + 1) > 16000) return [];
  for (let i = -nx; i <= nx; i++) for (let j = axis ? 0 : -ny; j <= ny; j++) {
    b.place(basis.world((i + offset) * dx, (j + (i % 2 ? .5 : 0)) * dy));
  }
  return b.dots;
}

function* layouts(part: Part, shape: ShapeAnalysis, core: Spec, rim: Spec, gap: number) {
  for (const delta of [0, -.18, .18]) {
    const size = spaced(core, gap + delta);
    const rows = shapeRows(part, size, shape, 'balanced', spaced(rim, gap + delta));
    for (const row of rows) {
      yield row;
      if (row.kind !== 'contour' || !row.dots.some(p => p.fixed)) continue;
      if (shape.tips.length && shape.axes.length) {
        yield { kind: 'diagonal', dots: interior(part, shape, size, row.dots, true, 1) };
      }
      for (const diagonal of [true, false]) {
        yield { kind: diagonal ? 'diagonal' : 'stagger', dots: interior(part, shape, size, row.dots, diagonal) };
      }
    }
  }
}

export function densityPlanner(pair: Pair, target: number, fitted = false) {
  if (!Number.isFinite(target) || target < 1 || target > 4) throw Error('Invalid visual gap');
  const cache = new Map<Part, Map<string, Trial[]>>();
  const shapes = new Map<Part, ShapeAnalysis | undefined>();
  const done = new Map<Dot[], Choice>();
  return (part: Part, base: Choice): Choice => {
    if (part.role !== 'fill' || part.field.mask.length > 1800000 || base.dots.length < 24 ||
        base.dots.length > 2100 || base.method === 'locked' || base.dots.some(p => p.lockId !== undefined)) return base;
    if (done.has(base.dots)) return done.get(base.dots)!;
    if (!shapes.has(part)) shapes.set(part, analyseShape(part.field, pair.small.pitchMm));
    const shape = shapes.get(part);
    if (!shape) return base;
    const core = base.after.large ? pair.large : pair.small;
    const rim = base.after.small ? pair.small : core;
    const key = core.id + '/' + rim.id;
    if (!cache.has(part)) cache.set(part, new Map());
    const trials = cache.get(part)!;
    if (!fitted && !trials.has(key)) trials.set(key, [...layouts(part, shape, core, rim, target)]);
    const samples = probes(part, pair.small.pitchMm);
    const small = spaced(pair.small, target), large = spaced(pair.large, target);
    // Compare every trial at the same requested physical pitch, including T.
    const normalise = (dots: Dot[]) => dots.map(p => ({ ...p, size: p.size.id === small.id ? small : large }));
    const baseline = normalise(base.dots);
    const reference = assess(part, { small, large, gap: pair.gap }, samples, baseline);
    const isolated = isolatedCount(baseline);
    const basis = shape.axes[0] && frame(shape.axes[0]);
    function symmetry(dots: Dot[]) {
      if (!basis) return 0;
      const near = neighbours(dots);
      return dots.filter(p => {
        const v = basis.local(p), q = basis.world(v.x, -v.y);
        return near(q).some(r => r.size.id === p.size.id && dist(q, r) < .06);
      }).length / dots.length;
    }
    const mirrored = symmetry(baseline);
    const limits = [...shape.tips, ...shape.notches].map(point => ({
      point, radius: Math.max(.8 * spaced(rim, target).pitchMm, Math.min(...baseline.map(p => dist(point, p))) + .35)
    }));
    function cost(dots: Dot[], grade: typeof reference) {
      const air = visualSpacing(dots, target);
      // A square row cell occupies one pitch squared. Compare the footprint
      // in mm² with the painted area, allowing for different sizes in a band.
      const area = dots.reduce((s, p) => s + p.size.pitchMm ** 2, 0);
      return (fitted ? 3 * grade.error : 0) + air.deviation + .65 * Math.abs(area / part.peak.area - 1) +
        1.5 * rhythm(dots) + .25 * (1 - flowingRows(dots).fraction) +
        2 * (1 - grade.coverage) + .24 * grade.worst;
    }
    let winner = base, best = cost(baseline, reference);
    const candidates = fitted ? fittedLayouts(part, shape, spaced(core, target), spaced(rim, target), baseline, samples) : trials.get(key)!;
    const initialError = fitted ? visualSpacing(baseline, target).deviation : 0;
    for (const trial of candidates) {
      const after = counts(trial.dots, pair);
      if (!!after.small !== !!base.after.small || !!after.large !== !!base.after.large) continue;
      const dots = normalise(trial.dots);
      if (limits.some(({ point, radius }) => !dots.some(p => dist(point, p) <= radius))) continue;
      const grade = assess(part, { small, large, gap: pair.gap }, samples, dots);
      if (grade.reason || grade.minGap === null || grade.minGap < pair.gap ||
          grade.coverage < reference.coverage - .055 || grade.worst > reference.worst + .38) continue;
      if (isolatedCount(dots) > isolated || symmetry(dots) < mirrored) continue;
      if (fitted && (visualSpacing(dots, target).deviation > initialError + .02 ||
          grade.worst > Math.max(1.25, reference.worst + .12) || grade.coverage < reference.coverage - .015)) continue;
      const score = cost(dots, grade);
      if (score >= best - .0001) continue;
      const original = dots.map(p => ({ ...p, size: p.size.id === small.id ? pair.small : pair.large }));
      winner = { ...base, dots: original, layout: (fitted ? 'fitted-' : 'density-') + trial.kind, after,
        grade: assess(part, pair, samples, original), roles: original.map(p => p.fixed ? 'primary' : 'fill') };
      best = score;
    }
    done.set(base.dots, winner);
    return winner;
  };
}
