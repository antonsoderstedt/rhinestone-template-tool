import type { Stone } from '../types/index';
import { type Part, dist } from './partMap';
import { planClosedRows } from './closedRows';
import { pathRows, snap } from './pathRows';
import { solid } from './partFill';
import { sampleField } from './regionField';
import { layoutMixedSolidDetailed } from './mixedFill';
import { counts, fits, inside, probes, repair, type Dot, type Pair, type Spec } from './sizeQuality';

function mono(part: Part, spec: Spec) {
  const job = { field: part.field, shapes: part.sources, hole: spec.holeDiameterMm, pitch: spec.pitchMm, minimum: spec.minCentreDistanceMm };
  if (part.role === 'accent') {
    if (part.peak.radius + part.field.cell < spec.visible / 2) return [];
    const p = part.sources[0]?.oval?.center ?? part.peak;
    return [{ ...snap(p), size: spec, fixed: true }];
  }
  const points = planClosedRows(part.sources, part.field, job.hole, job.pitch, job.minimum).stones;
  if (points) return points.map(p => ({ x: p.x, y: p.y, size: spec, fixed: true }));
  const lines = part.role === 'stroke' && part.sources[0]!.strokeWidthMm < job.hole + job.minimum ? pathRows(part, job) : null;
  const placed = lines?.stones.length && lines.lanes.every(l => l.placed.length) ? lines.stones : solid(part, job);
  return placed.map(p => ({ x: p.x, y: p.y, size: spec, fixed: p.kind !== 'fill' }));
}

type Method = 'small' | 'large' | 'core' | 'detail' | 'locked';
export function sizeCandidates(part: Part, pair: Pair, locks: Stone[]) {
  const { small, large, gap } = pair;
  const samples = probes(part, small.pitchMm);
  const prepare = (method: Method, input: Dot[], raw = counts(input, pair), excluded?: string) => {
    const fit = repair(part, pair, samples, input, method === 'core' || method === 'detail');
    const after = counts(fit.dots, pair);
    const missing = (method === 'core' || method === 'detail') && (!after.small || !after.large);
    const reason = excluded ?? fit.grade.reason ?? (missing ? 'single-size' : undefined);
    return { ...fit, method, raw, filtered: counts(input, pair), after, reason };
  };
  if (locks.length) {
    const fixed = locks.map(s => ({ ...s.center, size: s.stoneSize === large.id ? large : small, fixed: true, lockId: s.id }));
    return [prepare('locked', fixed)];
  }
  const a: Dot[] = mono(part, small), b: Dot[] = mono(part, large);
  const options = [prepare('small', a), prepare('large', b)];
  // Keep exact one-row arcs homogeneous. Avoid forcing one large accent into a tiny part.
  if (part.role === 'accent' || part.peak.radius < large.holeDiameterMm / 2 ||
    (part.role === 'stroke' && part.sources[0]!.strokeWidthMm < small.holeDiameterMm + small.minCentreDistanceMm)) return options;
  const core = layoutMixedSolidDetailed(part.field, {
    edge: small, inner: large, edgeRows: 1, trial: 'arcs', minCentreDistanceBetweenMm: (small.holeDiameterMm + large.holeDiameterMm) / 2 + gap,
  });
  const mix = core.stones.map(p => ({ x: p.x, y: p.y, size: p.size === 'inner' ? large : small, fixed: p.kind !== 'fill' }));
  const trace = core.trace!;
  options.push(prepare('core', mix, { small: trace.smallBefore, large: trace.largeBefore },
    trace.largeAfter ? undefined : trace.largeBefore ? 'cluster-filter' : 'no-room'));
  // Keep the large rows intact in broad areas. Replace runs near thin
  // terminals and tight bends, instead of swapping isolated hole labels.
  const fine = (p: Dot) => {
    if (!inside(part, p) || sampleField(part.field, p.x, p.y) < large.visible / 2) return true;
    if (part.ends.some(e => dist(e, p) < 1.4 * large.pitchMm)) return true;
    let depth = 0;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      depth = Math.max(depth, sampleField(part.field, p.x + Math.cos(angle) * large.pitchMm, p.y + Math.sin(angle) * large.pitchMm));
    }
    return depth < large.pitchMm;
  };
  const broad = b.filter(p => !fine(p));
  const details = a.filter(p => broad.every(q => fits(p, q, gap)));
  options.push(prepare('detail', [...broad, ...details], { small: a.length, large: b.length }));
  return options;
}
export type SizeChoice = ReturnType<typeof sizeCandidates>[number];
