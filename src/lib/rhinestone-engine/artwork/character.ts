import type { Point } from '../types/index';
import { extractContours } from './contours';
import { dist, move, sampler, unit, type Part } from './partMap';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { reflection, rhythm } from './guidedRows';
import { isolatedCount } from './composition';
import { assess, counts, fits, inside, probes, type Dot, type Pair } from './sizeQuality';
import type { SizeChoice } from './sizeCandidates';

type Kind = 'tip' | 'notch' | 'junction' | 'end' | 'pair' | 'opening' | 'accent';
export type Landmark = Point & { kind: Kind; weight: number; direction: Point };
const zero = { x: 0, y: 0 };
const depth = (part: Part, p: Point) => sampleField(part.field, p.x, p.y);

// Work on the visible component after painting, including raster imports.
// A bend must persist across two lengths measured in the stone pitch.
// Smaller paired counters carry more weight than repetitive texture.
export function findLandmarks(part: Part, pitch: number): Landmark[] {
  const { field, peak, holes } = part;
  if (part.role === 'accent') return [{ ...snap(peak), kind: 'accent', weight: 5, direction: zero }];
  if (field.mask.length > 2200000) return [];
  const marks: Landmark[] = [];
  function mark(p: Point, kind: Kind, weight: number, direction = zero) {
    marks.push({ ...snap(p), kind, weight, direction });
  }
  const compact = holes.filter(h => h.radius > .32 * pitch && h.radius < 3.6 * pitch && h.area < 60 * pitch * pitch).slice(0, 40);
  const axis = field.originX + field.cols * field.cell / 2;
  for (const h of compact) {
    const pair = compact.some(q => q !== h && Math.abs(q.y - h.y) < .65 * pitch && Math.abs(h.x + q.x - 2 * axis) < 1.5 * pitch &&
      Math.abs(h.area - q.area) < .22 * h.area && Math.abs(q.x - h.x) > 2 * pitch);
    // Reserve four independent sides of a counter. Stop at unpainted
    // space if a narrow wall cannot even support the centre of a stone.
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      for (let t = h.radius; t <= 6 * pitch; t += field.cell) {
        const p = move(h, d, t);
        if (depth(part, p) < 0) continue;
        if (depth(part, move(p, d, .4 * pitch)) > 0) mark(p, pair ? 'pair' : 'opening', pair ? 5 : 3, d);
        break;
      }
    }
  }
  for (const loop of extractContours(field, 0).slice(0, 64)) {
    if (loop.length < 4 * pitch) continue;
    const path = sampler([...loop.points, loop.points[0]!]);
    const n = Math.min(5400, Math.ceil(path.length / (pitch * .085)));
    const at = (s: number) => path.at((s + path.length) % path.length);
    for (let i = 0; i < n; i++) {
      const s = i * path.length / n, p = at(s);
      function turn(span: number) {
        const u = unit(p, at(s - span)), v = unit(p, at(s + span));
        return { cos: u.x * v.x + u.y * v.y, cross: u.x * v.y - u.y * v.x, axis: unit(zero, { x: u.x + v.x, y: u.y + v.y }) };
      }
      const a = turn(.78 * pitch), b = turn(Math.min(1.7 * pitch, path.length * .22));
      if (a.cos < -.43 || b.cos < -.43 || a.cross * b.cross <= 0 || a.axis.x * b.axis.x + a.axis.y * b.axis.y < .85) continue;
      const tip = a.cross > 0, d = tip ? b.axis : { x: -b.axis.x, y: -b.axis.y };
      if (depth(part, move(p, d, pitch * .45)) <= 0) continue;
      mark(p, tip ? 'tip' : 'notch', (tip ? 3.5 : 2.5) + a.cos + .6 * b.cos, d);
    }
  }
  // Ignore branches too short to read as intentional strokes.
  const key = (p: Point) => p.x + ',' + p.y;
  const ends = new Set(part.ends.map(key)), junctions = new Set(part.junctions.map(key));
  for (const path of part.paths) {
    if (!path.length || path.at(-1)!.s < 1.85 * pitch) continue;
    for (const p of [path[0]!, path.at(-1)!]) {
      if (p.width > 2.3 * pitch) continue;
      if (ends.has(key(p))) mark(p, 'end', 2);
      else if (junctions.has(key(p))) mark(p, 'junction', 2.45);
    }
  }
  const kept: Landmark[] = [];
  for (const m of marks.sort((a, b) => b.weight - a.weight || a.y - b.y || a.x - b.x)) {
    if (kept.every(p => dist(p, m) > 1.30 * pitch)) kept.push(m);
    if (kept.length === 80) break;
  }
  return kept;
}

type Choice = SizeChoice & { layout?: string };
export function protectCharacter(part: Part, pair: Pair, choice: Choice, marks: Landmark[]): Choice {
  const { dots } = choice;
  if (!marks.length || !dots.length || dots.length > 3000 || choice.method === 'locked' || dots.some(p => p.lockId !== undefined)) return choice;
  const list = dots.slice(), reserved = new Set<number>();
  let changes = 0;
  for (const mark of marks) {
    const tip = mark.kind === 'tip', rim = mark.kind === 'pair' || mark.kind === 'opening' || mark.kind === 'notch';
    const base = move(mark, mark.direction, (rim ? .44 : tip ? .36 : 0) * pair.small.pitchMm);
    let index = 0, nearest = Infinity;
    for (const [i, p] of list.entries()) {
      const d = dist(p, base);
      if (d < nearest) { nearest = d; index = i }
    }
    const p = list[index]!, pitch = p.size.pitchMm;
    const target = move(mark, mark.direction, (rim ? .43 : tip ? .36 : 0) * pitch);
    const error = dist(p, target);
    if (error < .13 * pitch || reserved.has(index) || error > 1.72 * pitch || tip && dist(p, mark) < .36 * pitch) {
      if (error < .26 * pitch) reserved.add(index);
      continue;
    }
    const near = list.filter(q => q !== p && dist(q, p) < 2.7 * pair.large.pitchMm);
    // A notch is negative space. When the disk is already clear, do
    // not pull a healthy row into it just to follow a sampled direction.
    const clear = depth(part, p) >= .48 * p.size.visible;
    if (rim && clear && (mark.kind !== 'pair' || error < .36 * pitch)) continue;
    const adjacent = near.filter(r => dist(p, r) < 1.24 * pitch);
    const continuing = adjacent.some(a => adjacent.some(b => {
      const u = unit(p, a), v = unit(p, b);
      return u.x * v.x + u.y * v.y < -.9 && Math.abs(dist(p,a) - dist(p,b)) < .12 * pitch;
    }));
    if (continuing && clear && (!tip || error < .45 * pitch)) continue;
    const safe = (q: Dot) => inside(part, q) && depth(part, q) >= (rim ? .49 : tip ? .23 : .13) * q.size.visible &&
      near.every(r => fits(q, r, pair.gap + .003));
    // An absent point may need a new stone. Never introduce a new size
    // or allow an isolated tip. A missing counter stays unpainted.
    if (tip && error > .86 * pitch) {
      const q = { ...p, ...snap(target), fixed: true };
      if (dist(q, p) < 1.26 * pitch && fits(q, p, pair.gap + .003) && safe(q)) {
        reserved.add(list.length); list.push(q); changes++; continue;
      }
    }
    if (error > .88 * pitch) continue;
    let best = p, cost = error;
    let follow: [number, Dot][] = [];
    const linked = (a: Dot, b: Dot) => dist(a, b) < .64 * (a.size.pitchMm + b.size.pitchMm);
    const direction = unit(p, target);
    for (const amount of [1, .75, .5, .25]) {
      const step = amount * Math.min(error, (tip ? .46 : rim ? .26 : .22) * pitch);
      const q = { ...p, ...snap(move(p, direction, step)) };
      if (!safe(q) || tip && dist(q, mark) >= dist(p, mark)) continue;
      // A tip cannot be pulled away from its row. Share the movement
      // with immediate neighbours and taper it back to the original row.
      const support: [number, Dot][] = [];
      if (tip && step > .22 * pitch) {
        for (const r of adjacent) {
          if (!linked(p, r) || dist(q, r) < 1.21 * pitch) continue;
          const j = list.indexOf(r);
          if (reserved.has(j)) continue;
          const t = { ...r, ...snap(move(r, unit(r, q), Math.min(.48 * step, dist(q, r) - 1.08 * pitch))) };
          if (!inside(part, t) || depth(part, t) < Math.min(depth(part, r), .42 * r.size.visible) || !fits(q, t, pair.gap + .003)) continue;
          if (list.some((v, i) => i !== index && i !== j && !fits(t, v, pair.gap + .003)) || support.some(([, v]) => !fits(t, v, pair.gap + .003))) continue;
          support.push([j, t]);
        }
      }
      const after = (r: Dot) => support.find(([i]) => list[i] === r)?.[1] ?? r;
      if (near.some(r => linked(r, p) && dist(after(r), q) > 1.37 * pitch)) continue;
      if (near.some(r => linked(r, p)) && !near.some(r => linked(after(r), q))) continue;
      const loss = dist(q, target) + .15 * step;
      if (loss < cost - .035) { best = q; cost = loss; follow = support }
    }
    if (best !== p) { for (const [j, t] of follow) list[j] = t; list[index] = best; reserved.add(index); changes++ }
  }
  if (!changes) return choice;
  const grade = assess(part, pair, probes(part, pair.small.pitchMm), list);
  if (grade.reason || grade.coverage < choice.grade.coverage - .008 || grade.error > choice.grade.error + .012 ||
    grade.worst > Math.max(1.1, choice.grade.worst + .09) || isolatedCount(list) > isolatedCount(dots) ||
    rhythm(list) > rhythm(dots) + .012 || reflection(part, list) > reflection(part, dots) + .018) return choice;
  return { ...choice, dots: list, grade, after: counts(list, pair), layout: choice.layout ? choice.layout + '+character' : 'character' };
}
