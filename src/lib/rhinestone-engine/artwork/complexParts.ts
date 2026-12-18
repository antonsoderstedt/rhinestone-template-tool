import type { Point } from '../types/index';
import type { SizeChoice } from './sizeCandidates';
import { type Part, sampler } from './partMap';
import { assess, counts, fits, inside, probes, type Dot, type Pair, type Spec } from './sizeQuality';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { rhythm, reflection } from './guidedRows';

type Style = 'opening' | 'branch' | 'mixed-branch';

// A rejected stone near a counter should not invalidate the entire silhouette.
// Keep the valid centres, search an inward neighbourhood and protect the same
// openings as the final assessment. All distances are in millimetres.
function refit(part: Part, pair: Pair, input: Dot[]) {
  const valid = input.filter(p => inside(part, p));
  const rejected = input.filter(p => !inside(part, p));
  if (!rejected.length || rejected.length > 100) return;
  for (const p of rejected) {
    let best: Dot | undefined, cost = Infinity;
    for (let i = 1; i <= 6; i++) {
      const radius = p.size.pitchMm * i / 8;
      for (let j = 0; j < 20; j++) {
        const a = j * Math.PI / 10;
        const q = { ...p, ...snap({ x: p.x + radius * Math.cos(a), y: p.y + radius * Math.sin(a) }) };
        const depth = sampleField(part.field, q.x, q.y);
        if (depth <= 0 || !inside(part, q) || valid.some(r => !fits(q,r,pair.gap + .002))) continue;
        const score = radius + Math.max(0, p.size.visible / 2 - depth);
        if (score < cost) { cost = score; best = q; }
      }
      if (best && cost <= radius + p.size.pitchMm / 8) break;
    }
    if (best) valid.push(best);
  }
  return valid;
}

// Work from the medial paths of the painted component. Endpoints and junctions
// are shared across branches. Split the remaining length into equal steps.
function trace(part: Part, pair: Pair, stock: Spec, mixed: boolean, gap: number, phase: number) {
  const dots: Dot[] = [];
  const paths = part.paths.map(cuts => sampler(cuts)).sort((a,b) => b.length - a.length);
  const place = (p: Point, size: Spec) => {
    const q = { ...snap(p), fixed: true, size };
    if (inside(part,q) && dots.every(r => fits(r,q,pair.gap + .003))) dots.push(q);
  };
  const accent = mixed ? pair.small : stock;
  for (const p of part.ends) place(p, accent);
  for (const p of part.junctions) place(p, accent);
  for (const line of paths) {
    if (line.length < .5 * accent.pitchMm) continue;
    const size = mixed && line.length < 4 * stock.pitchMm ? accent : stock;
    const pitch = Math.max(size.minCentreDistanceMm + .01, size.visible + gap);
    const n = Math.max(1, Math.min(Math.floor(line.length / (size.minCentreDistanceMm + .01)),
      Math.round(line.length / pitch)));
    for (let i=0; i<=n; i++) {
      const s = (i + phase) * line.length / n;
      if (s > line.length) break;
      const p = line.at(s);
      const before = dots.length;
      place(p, size);
      if (dots.length === before && mixed) place(p, accent);
    }
  }
  return dots;
}

export function interpretPart(part: Part, pair: Pair, choices: SizeChoice[], gap: number): SizeChoice[] {
  if (choices.some(c => c.method === 'locked') || part.field.mask.length > 1800000 ||
      part.paths.length > 256 || part.paths.reduce((n,p) => n+p.length,0)>6000 || part.holes.length > 160) return choices;
  const thin = part.peak.radius < pair.large.holeDiameterMm &&
    part.paths.some(p => p[p.length-1]!.s >= pair.small.minCentreDistanceMm * 1.5);
  if (!thin && !choices.some(c => c.reason === 'opening-or-mask' || c.reason === 'terminal')) return choices;
  const samples = probes(part,pair.small.pitchMm);
  const result = choices.slice();
  function solve(base: SizeChoice, stock: Spec, mixed: boolean) {
    let winner: SizeChoice | undefined, best = Infinity;
    const consider = (dots: Dot[] | undefined, style: Style) => {
      if (!dots?.length || dots.length > 2500) return;
      const after = counts(dots,pair);
      if (mixed && (!after.large || !after.small)) return;
      const grade = assess(part,pair,samples,dots);
      if (grade.reason || grade.minGap !== null && grade.minGap < pair.gap ||
          grade.coverage < .80 || grade.worst > 2.15) return;
      const visual = .22 * rhythm(dots) + .08 * reflection(part,dots);
      const score = grade.error + .15 * grade.worst + visual;
      if (score >= best) return;
      best = score;
      winner = { ...base, dots, grade, after, filtered: after, reason: undefined, visual, interpretation: style };
    };
    if (base.reason === 'opening-or-mask') consider(refit(part,pair,base.dots),'opening');
    if (thin || base.reason === 'terminal') {
      for (const step of [gap,stock.pitchMm-stock.visible]) for (const phase of [0,.5]) {
        consider(trace(part,pair,stock,mixed,step,phase),mixed?'mixed-branch':'branch');
      }
    }
    return winner;
  }
  for (const [i,c] of choices.entries()) {
    if (!c.reason || c.method !== 'small' && c.method !== 'large') continue;
    result[i] = solve(c,pair[c.method],false) ?? c;
  }
  // An all-line drawing may have no conventional core. Use whole main runs
  // for the larger stock and short links for the smaller stock.
  if (thin && part.paths.length >= 2 && choices.some(c => c.reason) && !choices.some(c => !c.reason && c.after.small && c.after.large)) {
    const mixed = solve({ ...choices[0]!, method:'detail', reason:'single-size' },pair.large,true);
    if (mixed) {
      const i = result.findIndex(c=>c.method==='detail');
      if (i < 0) result.push(mixed);
      else result[i]=mixed;
    }
  }
  return result;
}

// A short stroke between two filled parts may need space at both ends.
// Search complete, evenly spaced rows on its own centreline. Neighbours
// (including user locks) remain immovable.
export function fitBetween(part: Part, pair: Pair, size: Spec, neighbours: Dot[]) {
  if (part.paths.length !== 1 || part.peak.radius >= size.holeDiameterMm) return;
  const line = sampler(part.paths[0]!);
  const step = size.minCentreDistanceMm + .01;
  if (line.length < step || line.length > 10 * step) return;
  const near = neighbours.filter(p => part.paths[0]!.some(q =>
    Math.hypot(p.x - q.x, p.y - q.y) < pair.large.minCentreDistanceMm + line.length));
  const samples = probes(part, pair.small.pitchMm);
  let winner: Dot[] | undefined, best = Infinity;
  for (let left = 0; left <= 7; left++) for (let right = 0; right <= 7; right++) {
    const start = step * left / 8;
    const length = line.length - start - step * right / 8;
    const n = Math.floor(length / step);
    if (n < 1) continue;
    const row: Dot[] = [];
    for (let i = 0; i <= n; i++) {
      const q = { ...snap(line.at(start + i * length / n)), size, fixed: true };
      if (!inside(part,q) || near.some(p => !fits(p,q,pair.gap + .003))) break;
      row.push(q);
    }
    if (row.length !== n + 1) continue;
    const grade = assess(part,pair,samples,row);
    const score = grade.error + .15 * grade.worst;
    if (grade.reason || grade.coverage < .8 || grade.worst > 2.15 || score >= best) continue;
    winner = row;
    best = score;
  }
  return winner;
}
