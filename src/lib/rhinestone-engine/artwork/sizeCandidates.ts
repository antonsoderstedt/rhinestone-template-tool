import type { Stone } from '../types/index';
import { type Part, dist } from './partMap';
import { planClosedRows } from './closedRows';
import { pathRows, snap } from './pathRows';
import { junctionPaths, rhythm, reflection, settle, smoothSeam } from './guidedRows';
import { solid } from './partFill';
import { sampleField } from './regionField';
import { layoutMixedSolidDetailed } from './mixedFill';
import { assess, counts, fits, inside, probes, repair, type Dot, type Pair, type Spec } from './sizeQuality';

function mono(part: Part, spec: Spec, guided: boolean) {
  const job = { field: part.field, shapes: part.sources, hole: spec.holeDiameterMm, pitch: spec.pitchMm, minimum: spec.minCentreDistanceMm };
  if (part.role === 'accent') {
    if (part.peak.radius + part.field.cell < spec.visible / 2) return [];
    const p = part.sources[0]?.oval?.center ?? part.peak;
    return [{ ...snap(p), size: spec, fixed: true }];
  }
  const points = planClosedRows(part.sources, part.field, job.hole, job.pitch, job.minimum).stones;
  if (points) return points.map(p => ({ x: p.x, y: p.y, size: spec, fixed: true }));
  if (guided && part.role === 'stroke' && part.sources[0]!.strokeWidthMm < job.hole + job.minimum) {
    const source = part.sources[0]!;
    const split = junctionPaths(source.polylines);
    const joined = { ...part, sources: [{ ...source, polylines: split }] };
    const trials = [pathRows(part, job), pathRows(joined, job), pathRows(joined, job, 1, 2, 1.035)];
    const score = (r: typeof trials[number]) => r.lanes.reduce((sum,l) => sum + l.breaks.length + (l.placed.length ? 0 : 4),0);
    const best = trials.filter(r=>r.lanes.length && r.lanes.every(l=>l.placed.length))
      .sort((a,b)=>score(a)-score(b)||b.stones.length-a.stones.length)[0];
    if (best) return best.stones.map(p=>({x:p.x,y:p.y,size:spec,fixed:true}));
  }
  const lines = part.role === 'stroke' && part.sources[0]!.strokeWidthMm < job.hole + job.minimum ? pathRows(part, job) : null;
  const placed = lines?.stones.length && lines.lanes.every(l => l.placed.length) ? lines.stones : solid(part, job);
  return placed.map(p => ({ x: p.x, y: p.y, size: spec, fixed: p.kind !== 'fill' }));
}

type Method = 'small' | 'large' | 'core' | 'detail' | 'locked';
export function sizeCandidates(part: Part, pair: Pair, locks: Stone[], guided = false) {
  const { small, large, gap } = pair;
  const samples = probes(part, small.pitchMm);
  const prepare = (method: Method, input: Dot[], raw = counts(input, pair), excluded?: string) => {
    const start = guided ? settle(part, pair, input) : input;
    let fit = repair(part, pair, samples, start, method === 'core' || method === 'detail');
    const style = (dots: Dot[]) => .22 * rhythm(dots) + .08 * reflection(part, dots);
    let visual = 0;
    if (guided && !fit.grade.reason && method !== 'locked') {
      visual = style(fit.dots);
      if (fit.dots.some(p=>!p.fixed)) {
        const dots = smoothSeam(part, pair, fit.dots);
        const grade = assess(part, pair, samples, dots);
        const cost = style(dots);
        if (!grade.reason && grade.worst <= fit.grade.worst + .02 && grade.error + cost < fit.grade.error + visual) {
          fit = {...fit,dots,grade}; visual = cost;
        }
      }
    }
    const after = counts(fit.dots, pair);
    const missing = (method === 'core' || method === 'detail') && (!after.small || !after.large);
    const reason = excluded ?? fit.grade.reason ?? (missing ? 'single-size' : undefined);
    return { ...fit, visual, method, raw, filtered: counts(input, pair), after, reason };
  };
  if (locks.length) {
    const fixed = locks.map(s => ({ ...s.center, size: s.stoneSize === large.id ? large : small, fixed: true, lockId: s.id }));
    return [prepare('locked', fixed)];
  }
  const a: Dot[] = mono(part, small, guided), b: Dot[] = mono(part, large, guided);
  // A single centreline can leave gaps around tight crossings. Compare
  // a contour-following alternative if a substantial part of the ink is lost.
  const single = (method: 'small'|'large', size: Spec, input: Dot[]) => {
    const row = prepare(method,input);
    if (!guided || part.role !== 'stroke' || row.grade.coverage >= .9 ||
      part.sources[0]!.strokeWidthMm >= size.holeDiameterMm + size.minCentreDistanceMm) return row;
    const candidate = solid(part,{field:part.field,shapes:part.sources,hole:size.holeDiameterMm,
      pitch:size.pitchMm,minimum:size.minCentreDistanceMm});
    const contour = prepare(method,candidate.map(p=>({x:p.x,y:p.y,size,fixed:p.kind!=='fill'})));
    return !contour.reason && contour.grade.coverage > row.grade.coverage &&
      contour.grade.error + contour.visual < row.grade.error + row.visual ? contour : row;
  };
  const options = [single('small',small,a), single('large',large,b)];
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
export type SizeChoice = ReturnType<typeof sizeCandidates>[number] & { interpretation?: 'opening' | 'branch' | 'mixed-branch' };
