import { detailPaths } from './featureDetails';
import type { Point } from '../types/index';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import { type Part, dist, sampler, unit } from './partMap';
import { sampleField } from './regionField';
import { type Dot, type Pair, assess, counts, fits, inside, probes } from './sizeQuality';
import { simplifyLine } from './composition';
import { snap } from './pathRows';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[]; feature?: string };
type Run = { points: Point[]; width: number; length: number; weight: number };

// Use the distance to the nearest ink edge away from crossings. Measuring
// the full cross-section right at a junction exaggerates thin spokes.
function hierarchy(part: Part, pitch: number, focus: boolean) {
  if (!part.junctions.length || part.paths.length > 160 || part.field.mask.length > 1800000 ||
      part.peak.radius > 1.15 * pitch || part.paths.reduce((n,p) => n+p.length,0) > 4000) return;
  const details = focus ? detailPaths(part) : undefined;
  if (focus && !details?.size) return;
  const runs: Run[] = [];
  const widths: number[] = [];
  for (const path of part.paths) {
    const length = path.at(-1)!.s;
    if (path.length < 3 || length < .45 * pitch) continue;
    const values = path.slice(1,-1).map(p=>2*sampleField(part.field,p.x,p.y)).sort((a,b)=>a-b);
    const width = values[Math.floor(.35*values.length)] ?? 0;
    const points = simplifyLine(path, Math.min(.17 * pitch, .32 * width));
    runs.push({ points, width, length, weight:details?.has(path) ? 1 : 0 });
    if (length >= 2.4 * pitch) {
      for (let s=0; s<length; s+=pitch) widths.push(width);
    }
  }
  if (widths.length < 10 || widths.length > 650) return;
  widths.sort((a,b)=>a-b);
  const low = widths[Math.floor(.18 * widths.length)]!;
  const high = widths[Math.floor(.88 * widths.length)]!;
  if (low <= 0 || high > 1.5 * pitch) return;
  if (focus) {
    // Regular grids and concentric targets have no distinctive inner gesture.
    if (high > 1.42 * low || part.holes.length > 10 || !runs.some(r=>
      r.length>3*pitch && r.length>1.10*dist(r.points[0]!,r.points.at(-1)!))) return;
  } else {
    if (high < 1.45 * low || high-low < Math.max(.22 * pitch, 4*part.field.cell)) return;
    for (const r of runs) r.weight = Math.min(1,Math.max(0,(r.width-low)/(high-low)));
  }
  const strong = runs.filter(r=>r.weight>.75 && r.length>2*pitch);
  const weak = runs.filter(r=>r.weight<.25 && r.length>2*pitch);
  if (!strong.length || !weak.length) return;
  // Continue a strong line through junctions before laying subordinate rows.
  // Prefer the straightest continuation of comparable thickness.
  const sorted = runs.sort((a,b)=>b.weight-a.weight || b.length-a.length);
  const routes: Run[] = [];
  const used = new Set<Run>();
  for (const run of sorted) {
    if (used.has(run)) continue;
    used.add(run);
    const points = run.points.slice();
    for (let side=0; side<2; side++) {
      points.reverse();
      while (dist(points[0]!,points.at(-1)!) > .01) {
        const last = points.at(-1)!, u = unit(points.at(-2)!,last);
        let best = .6, next: Run | undefined, rest: Point[] = [];
        for (const candidate of sorted) {
          if (used.has(candidate) || Math.abs(candidate.weight-run.weight)>.22) continue;
          for (const forward of [true,false]) {
            const p = candidate.points;
            if (dist(last,forward?p[0]!:p.at(-1)!) > .01) continue;
            const v = unit(last,forward?p[1]!:p.at(-2)!);
            const score = u.x*v.x+u.y*v.y;
            if (score <= best) continue;
            best = score;
            next = candidate;
            rest = forward ? p.slice(1) : p.slice(0,-1).reverse();
          }
        }
        if (!next) break;
        used.add(next);
        points.push(...rest);
      }
    }
    routes.push({ ...run, points:simplifyLine(points,.16*pitch) });
  }
  return { routes, strong, weak };
}

// Measure visible emphasis along the source paths. Keep a check on the
// weakest point as well as mean coverage so gaps cannot earn contrast.
function evidence(lines: Run[], dots: Dot[], pitch: number) {
  let total=0, n=0, worst=0;
  for (const run of lines) {
    const line = sampler(run.points);
    for (let s=.5*pitch; s<line.length-.5*pitch; s+=.22*pitch) {
      const p = line.at(s);
      let nearest = Infinity;
      for (const d of dots) nearest = Math.min(nearest,dist(p,d) / d.size.visible);
      total += Math.max(0,1-nearest);
      worst = Math.max(worst,nearest);
      n++;
    }
  }
  return { strength:total/Math.max(1,n), worst };
}

export function lineWeightPlanner(pair: Pair, gap: number, focus = false) {
  const cache = new Map<Part, Map<number, ReturnType<typeof hierarchy>>>();
  return (part: Part, choice: Choice): Choice => {
    if (choice.method==='locked' || choice.dots.length>900 || choice.dots.length<10 ||
        choice.dots.some(d=>d.lockId)) return choice;
    const { small, large } = choice.after;
    const main = large ? pair.large : pair.small;
    const detail = small ? pair.small : pair.large;
    const pitch = main.pitchMm;
    const plans = cache.get(part) ?? new Map<number, ReturnType<typeof hierarchy>>();
    cache.set(part,plans);
    if (!plans.has(pitch)) plans.set(pitch,hierarchy(part,pitch,focus));
    const map = plans.get(pitch);
    if (!map) return choice;
    const { routes, strong, weak } = map;
    const samples = probes(part,pair.small.pitchMm);
    const a = evidence(strong,choice.dots,pitch), b = evidence(weak,choice.dots,pitch);
    let best = a.strength-b.strength+.045, winner = choice;
    // Interior seams are often very short. Preserve a clear enclosing
    // silhouette even when stronger contrast would score higher.
    for (const contrast of (focus ? [.10,.04,0] : [.25,.17,.1])) {
      const dots: Dot[] = [], roles: CompositionRole[] = [];
      const primary = new Set<Dot>();
      for (const run of routes) {
        const size = run.weight >= .65 ? main : detail;
        const minimum = size.minCentreDistanceMm + .015;
        const target = Math.max(minimum,Math.min(1.52*size.pitchMm,
          (size.visible+gap)*(1+contrast*(1-run.weight)-.25*run.weight)));
        function place(p: Point, dir: Point) {
          // A protected opening can graze the centreline. Search locally
          // within the stroke before giving up an entire interval.
          const near = dots.filter(d => dist(p,d) < 2*pair.large.pitchMm);
          if (near.some(d => dist(p,d) < .55*minimum)) return;
          const inset = Math.min(.36*run.width,.2*minimum);
          for (const step of [0,.12,-.12,.24,-.24]) for (const side of [0,.5,-.5,1,-1]) {
            const q = { ...snap({
              x:p.x + step*minimum*dir.x - side*inset*dir.y,
              y:p.y + step*minimum*dir.y + side*inset*dir.x
            }), fixed:true, size };
            if (!inside(part,q) || near.some(d=>!fits(q,d,pair.gap+.002+
              (run.weight<.25 && primary.has(d) ? .16*minimum : 0)))) continue;
            dots.push(q);
            if (run.weight>=.65) primary.add(q);
            roles.push(run.weight>=.65?'primary':'secondary');
            return;
          }
        }
        const points = run.points;
        // Pin real corners, then divide the arc between them evenly.
        let start=0;
        for (let i=1;i<points.length;i++) {
          const u = unit(points[i-1]!,points[i]!);
          if (i<points.length-1) {
            const v = unit(points[i]!,points[i+1]!);
            if (u.x*v.x+u.y*v.y>.76) continue;
          }
          const line = sampler(points.slice(start,i+1));
          const n = Math.max(1,Math.min(Math.floor(line.length/minimum),Math.round(line.length/target)));
          const attempt = (s: number) => place(line.at(s),unit(line.at(s-1),line.at(s+1)));
          for (let k=0;k<=n;k++) attempt(k*line.length/n);
          // A crossing may occupy the intended position from the side.
          // Revisit only long empty stretches on this arc.
          for (const fraction of [.5,.2,.8]) for (let k=0;k<n;k++) {
            const s = (k+fraction)*line.length/n;
            const p = line.at(s);
            if (dots.every(d => dist(p,d) > .81*minimum)) attempt(s);
          }
          start=i;
        }
      }
      const after = counts(dots,pair);
      if (!!after.large!==!!large || !!after.small!==!!small ||
          dots.length < (focus ? .84 : .76)*choice.dots.length || dots.length > 1.24*choice.dots.length) continue;
      const grade = assess(part,pair,samples,dots);
      if (grade.reason || grade.coverage<choice.grade.coverage-.055 ||
          grade.worst>Math.max(1.5,choice.grade.worst+.12) ||
          part.ends.some(p=>!dots.some(d=>dist(p,d)<.8*d.size.pitchMm))) continue;
      const first=evidence(strong,dots,pitch), second=evidence(weak,dots,pitch);
      if (first.strength<a.strength-.005 || first.worst>Math.max(1.3,a.worst) ||
          second.worst>Math.max(1.45,b.worst)) continue;
      const score = first.strength-second.strength;
      if (score<.08 || score<=best) continue;
      best=score;
      winner={ ...choice,dots,after,roles,grade, ...(focus ?
        { layout:'interior-lines', feature:'interior' } : { layout:'line-weight' }) };
    }
    return winner;
  };
}
