import { extractContours } from './contours';
import type { PlacedStone } from './rowsLayout';
import { layoutRows } from './rowsLayout';
import { relaxFill } from './relax';
import { sampleField } from './regionField';
import { type Job, type Part, dist, sampler } from './partMap';
import { StoneIndex, minimumHoleGap } from '../quality/artworkQuality';
import { snap } from './pathRows';

export type Candidate = { method: string; stones: PlacedStone[] };
export function clear(stones: PlacedStone[], minimum: number) {
  return minimumHoleGap(stones.map(center => ({ center, holeDiameterMm: 0 }))) >= minimum;
}

export function solid(part: Part, { hole, minimum, pitch }: Job) {
  const opts = { holeDiameterMm: hole, minCentreDistanceMm: minimum, pitchMm: pitch };
  const initial = layoutRows(part.field, { ...opts, rows: 1, overhang: true, fillRemainder: true, latticeClearance: .92 });
  return relaxFill(part.field, initial, { ...opts, insetMm: hole / 2 });
}

// Sample the same visible area for every alternative. Along the seam also
// measure how much of the inner strip is too far from any centre.
export function evaluator(part: Part, job: Job) {
  const { field, holes } = part, { hole, pitch, minimum } = job;
  const { cell, cols, rows, originX, originY, sdf } = field;
  const stride = Math.max(1, Math.floor(pitch / (5 * cell)));
  const probes: { x: number; y: number; seam: boolean }[] = [];
  for (let r = 1; r < rows; r += stride)for (let c = 1; c < cols; c += stride) {
    const depth = sdf[r * cols + c]!;
    if (depth > 0) probes.push({ x: originX + (c + .5) * cell, y: originY + (r + .5) * cell, seam: depth > hole / 2 + .5 * pitch && depth < hole / 2 + pitch });
  }
  const seams = extractContours(field, hole / 2 + .75 * pitch).map(loop => {
    const curve = sampler([...loop.points, loop.points[0]!]);
    const n = Math.ceil(curve.length / (pitch * .35));
    return Array.from({ length: n }, (_, i) => curve.at(i * curve.length / n));
  });
  return ({ method, stones }: Candidate) => {
    const index = new StoneIndex(stones, pitch);
    let misses = 0, seam = 0, seamMiss = 0, error = 0, worst = 0;
    for (const p of probes) {
      const d = Math.min(2 * pitch, index.nearest(p.x, p.y, 2 * pitch)) / pitch;
      if (d > .75) misses++;
      if (p.seam) { seam++; if (d > .74) seamMiss++; }
      worst = Math.max(worst, d);
      error += d * d;
    }
    let longestMiss = 0;
    for (const seamPath of seams) {
      let run = 0;
      const missing = seamPath.map(p => index.nearest(p.x, p.y, pitch) > .75 * pitch);
      for (const miss of missing.concat(missing)) {
        run = miss ? run + 1 : 0;
        longestMiss = Math.max(longestMiss, Math.min(run, missing.length));
      }
    }
    const violated = stones.some(p => sampleField(field, p.x, p.y) <= 0 ||
      holes.some(h => dist(h, p) < h.radius + hole / 2));
    const valid = !!stones.length && !violated && clear(stones, minimum);
    const area = 1 - misses / Math.max(1, probes.length);
    const seamLoss = seamMiss / Math.max(1, seam);
    const score = error / Math.max(1, probes.length) + .8 * (1 - area) + .18 * seamLoss + .025 * worst + .003 * longestMiss;
    return { method, valid, area, seamLoss, longestMiss, worst, score, count: stones.length };
  };
}

export function chooseFill(part: Part, job: Job, baseline: PlacedStone[]) {
  const { field } = part, { hole, pitch, minimum } = job;
  const evaluate = evaluator(part, job);
  const options = { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minimum, overhang: true };
  const base: Candidate = { method: 'solid', stones: baseline };
  const candidates: Candidate[] = [base];
  const edge = layoutRows(field, { ...options, rows: 1, fillRemainder: false }).map(p => ({ ...p, ...snap(p) }));
  const contour = layoutRows(field, { ...options, rows: 'all', fillRemainder: false }).map(p => ({ ...p, ...snap(p) }));
  candidates.push({ method: 'contour', stones: contour });
  // Try the same fixed boundary with a straight or staggered interior,
  // in both orientations and at two origins. Filter before local relaxation.
  const edgeIndex = new StoneIndex(edge, pitch);
  for (const stagger of [false, true]) for (const swap of [false, true]) for (const phase of [0, .5]) {
    const w = (swap ? field.rows : field.cols) * field.cell, h = (swap ? field.cols : field.rows) * field.cell;
    const step = stagger ? pitch * Math.sqrt(.75) : pitch;
    const stones = edge.slice();
    for (let j = 0; j * step < h; j++)for (let i = 0; i * pitch < w; i++) {
      const a = (i + phase + (stagger && j % 2 ? .5 : 0)) * pitch, b = (j + phase) * step;
      const p = snap({ x: field.originX + (swap ? b : a), y: field.originY + (swap ? a : b) });
      if (sampleField(field, p.x, p.y) < hole / 2 || edgeIndex.nearest(p.x, p.y, minimum) < minimum) continue;
      stones.push({ ...p, row: j + 1, kind: 'fill' });
    }
    candidates.push({ method: (stagger ? 'hex' : 'square') + (swap ? '-v' : '-h') + '-' + phase, stones });
  }
  const scores = candidates.map(evaluate);
  function best() {
    let winner = -1;
    scores.forEach((s, i) => { if (s.valid && (winner < 0 || s.score < scores[winner]!.score)) winner = i; });
    return winner;
  }
  // Relax only the free interior of promising alternatives. Check the
  // locked coordinates again after rounding and before accepting the result.
  const shortlist = scores.map((s, i) => ({ ...s, i })).filter(s => s.i > 0 && s.valid).sort((a, b) => a.score - b.score).slice(0, 2);
  for (const { i } of shortlist) {
    const src = candidates[i]!;
    const relaxed = relaxFill(field, src.stones, { ...options, insetMm: hole / 2, iterations: 18, lockBoundary: true })
      .map(p => ({ ...p, ...snap(p) }));
    const coords = new Set(relaxed.map(p => p.x + ',' + p.y));
    if (src.stones.some(p => p.kind !== 'fill' && !coords.has(p.x + ',' + p.y))) continue;
    const candidate = { method: src.method + '-relaxed', stones: relaxed };
    candidates.push(candidate); scores.push(evaluate(candidate));
  }
  const chosen = best();
  return { choice: candidates[chosen] ?? base, scores };
}
