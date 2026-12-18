import type { PolylinePoint as Point } from '../path/polyline';
import type { PlacedStone } from './rowsLayout';
import { type Job, type Part, analyseParts, dist, unit } from './partMap';
import { sampleField } from './regionField';
import { planClosedRows } from './closedRows';
import { type Lane, pathRows, snap } from './pathRows';
import { chooseFill, clear, evaluator, solid, type Candidate } from './partFill';

type Summary = Omit<Part, 'field' | 'sources'> & {
  sourceIds: string[]; method: string; count: number; copyOf?: string; lanes: Lane[];
  scores: ReturnType<ReturnType<typeof evaluator>>[];
};
export type ComplexStone = PlacedStone & { partId: string };
export type ComplexResult = { stones: ComplexStone[]; parts: Summary[]; fallback?: string };

// An equal bounding box is insufficient. Verify isometry on every source
// subpath (including counters), then validate the copy in the visible mask.
export function isometry(a: Part, b: Part) {
  if (a.sources.length !== 1 || b.sources.length !== 1 || a.holes.length !== b.holes.length) return;
  const s = a.sources[0]!, t = b.sources[0]!;
  if (s === t || s.fill !== t.fill || s.stroke !== t.stroke || s.strokeWidthMm !== t.strokeWidthMm ||
    s.polylines.length !== t.polylines.length || s.fillRule !== t.fillRule) return;
  const p = s.polylines.flatMap(l => l.points), q = t.polylines.flatMap(l => l.points);
  if (p.length !== q.length || p.length < 3 || s.polylines.some((l, i) => l.points.length !== t.polylines[i]!.points.length || l.closed !== t.polylines[i]!.closed)) return;
  const origin = p[0]!, target = q[0]!, k = p.findIndex(v => dist(v, origin) > 1);
  if (k < 1) return;
  const u = unit(origin, p[k]!), v = unit(target, q[k]!);
  for (const sign of [1, -1]) {
    const transform = (r: Point) => {
      const x = r.x - origin.x, y = r.y - origin.y;
      const along = x * u.x + y * u.y, across = sign * (y * u.x - x * u.y);
      return snap({ x: target.x + along * v.x - across * v.y, y: target.y + along * v.y + across * v.x });
    };
    if (p.every((r, i) => dist(transform(r), q[i]!) < .002)) return transform;
  }
}

export function planComplex(job: Job, reference?: PlacedStone[]): ComplexResult {
  const { pitch, hole, minimum } = job;
  const fallback = (reason: string): ComplexResult => ({ stones: [], parts: [], fallback: reason });
  if (job.field.mask.length > 3000000) return fallback('grid-limit');
  let parts: Part[];
  try { parts = analyseParts(job); } catch (error) {
    if (error instanceof RangeError) return fallback('part-limit');
    throw error;
  }
  if (!parts.length) return fallback('part-limit');
  const stones: ComplexStone[] = [], summaries: Summary[] = [];
  for (const [index, part] of parts.entries()) {
    const { field, sources, ...map } = part;
    const local = reference?.filter(s => sampleField(field, s.x, s.y) > 0);
    const evaluate = evaluator(part, job);
    let candidate: Candidate | undefined, copyOf: string | undefined, lanes: Lane[] = [];
    let scores: Summary['scores'] = [];
    for (let j = 0; j < index; j++) {
      const other = parts[j]!, transform = isometry(other, part);
      if (!transform) continue;
      const copy = stones.filter(s => s.partId === other.id).map(s => ({ ...s, ...transform(s) }));
      const test = { method: 'copy', stones: copy };
      if (!evaluate(test).valid || copy.some(p => stones.some(s => dist(s, p) < minimum))) continue;
      candidate = test; copyOf = other.id; break;
    }
    if (!candidate && part.role === 'accent') {
      const center = sources[0]?.oval?.center ?? part.peak;
      const fits = part.peak.radius >= .22 * hole;
      candidate = { method: fits ? 'accent' : 'below-scale', stones: fits ? [{ ...snap(center), kind: 'edge', row: 0 }] : [] };
    }
    if (!candidate && part.role === 'stroke' && sources[0]?.oval) {
      const rows = planClosedRows(sources, field, hole, pitch, minimum);
      if (rows.stones) candidate = { method: 'closed', stones: rows.stones.map(({ x, y, row, kind }) => ({ x, y, row, kind })) };
    }
    if (!candidate && (part.role === 'stroke' || part.role === 'band')) {
      const alternatives = part.role === 'band'
        ? [1, -1].flatMap(sign => [2, 4, 6].flatMap(window => [1, .98].map(step => pathRows(part, job, sign, window, step))))
        : (part.junctions.length > 1 ? [0, -.2, .2, -.4, .4] : [0]).flatMap(phase =>
          [1, .99, 1.01, .98, 1.02].map(step => pathRows(part, job, 1, 2, step, phase)));
      let best = Infinity;
      for (const plan of alternatives) {
        if (!plan.stones.length || plan.lanes.some(l => !l.placed.length)) continue;
        if (part.role === 'band' && plan.lanes[0]!.breaks.length) continue;
        const test = { method: part.role, stones: plan.stones };
        const quality = evaluate(test);
        const score = quality.score + .008 * plan.lanes.reduce((sum, l) => sum + l.breaks.length, 0);
        if (quality.valid && quality.area > .80 && score < best) {
          candidate = test; lanes = plan.lanes; best = score;
        }
      }
      // Avoid forcing an inferred band onto a letter with broad terminals.
      if (candidate && local?.length) {
        const base = evaluate({ method: 'solid', stones: local });
        if (base.valid && evaluate(candidate).area < base.area - .035) {
          candidate = undefined; lanes = [];
        }
      }
    }
    if (!candidate) {
      const fill = chooseFill(part, job, local?.length ? local : solid(part, job));
      candidate = fill.choice; scores = fill.scores;
    }
    if (!scores.length) {
      if (local?.length) scores.push(evaluate({ method: 'solid', stones: local }));
      scores.push(evaluate(candidate));
    }
    if (candidate.stones.length && !scores.find(s => s.method === candidate!.method)?.valid) return fallback('invalid-part');
    for (const p of candidate.stones) stones.push({ ...p, partId: part.id });
    summaries.push({ ...map, sourceIds: sources.map(s => s.sourceId ?? ''), method: candidate.method, count: candidate.stones.length, copyOf, lanes, scores });
  }
  if (!stones.length || !clear(stones, minimum)) return fallback('part-conflict');
  return { stones, parts: summaries };
}
