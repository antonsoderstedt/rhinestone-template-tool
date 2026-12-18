import type { Point } from '../types/index';
import type { Polyline } from '../path/polyline';
import type { Landmark } from './character';
import type { Region } from './sharedBoundary';
import type { Design } from './design';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import { dist, unit, sampler, move, type Part } from './partMap';
import { extractContours } from './contours';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { neighbours, rhythm, reflection, junctionPaths } from './guidedRows';
import { isolatedCount } from './composition';
import { assess, counts, fits, inside, probes, type Dot, type Pair, type Spec } from './sizeQuality';
import { distribution, type Rating } from './portfolio';
import { profileOf } from './rowProfile';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
type Lane = { points: Point[]; closed: boolean; role: CompositionRole; group: number };
type Mode = 'ribbon' | 'rings' | 'breathing';
type Space = (p: Point) => number;

// Medians from calibrateO. Keep the same template family for each
// alternative to prevent a layout from setting its own targets.
function family(sparse: number) {
  if (sparse < .25) return { spacing: .99493, rim: .62291, core: .04512, run: .86476 };
  if (sparse < .65) return { spacing: .98419, rim: .84539, core: .00595, run: .65455 };
  return { spacing: 1, rim: 1, core: 0, run: .72864 };
}

export function laneCount(width: number, size: Spec, step: number, margin: number) {
  return Math.max(1, 1 + Math.floor((width - 2 * margin) / Math.max(step, size.minCentreDistanceMm + .01)));
}

// At a fork pair the two tangents with the smallest deflection.
// Other branches stop against that continuous route during fitting.
export function routes(paths: Polyline[]) {
  const lines = junctionPaths(paths).filter(l => l.points.length > 1).map(l => ({ ...l, points: l.points.slice() }));
  if (lines.length <= 64) for (; ;) {
    let best = .74, match: { i: number; j: number; a: Point[]; b: Point[] } | undefined;
    for (const [i, l] of lines.entries()) for (let j = i + 1; j < lines.length; j++) {
      const r = lines[j]!;
      if (l.closed || r.closed) continue;
      for (const a of [l.points, l.points.slice().reverse()]) for (const b of [r.points, r.points.slice().reverse()]) {
        if (dist(a.at(-1)!, b[0]!) > .01) continue;
        const u = unit(a.at(-2)!, a.at(-1)!), v = unit(b[0]!, b[1]!);
        const score = u.x * v.x + u.y * v.y;
        if (score > best) { best = score; match = { i, j, a, b } }
      }
    }
    if (!match) break;
    const { i, j, a, b } = match;
    lines[i] = { points: a.concat(b.slice(1)), closed: dist(a[0]!, b.at(-1)!) < .01 };
    lines.splice(j, 1);
  }
  return lines.sort((a, b) => sampler(b.points).length - sampler(a.points).length);
}

function smooth(line: Polyline, pitch: number) {
  const { closed, points } = line;
  const curve = sampler(closed ? [...points, points[0]!] : points);
  const n = Math.max(4, Math.ceil(curve.length / (pitch * .22)));
  if (n > 20000) return [];
  const samples = Array.from({ length: closed ? n : n + 1 }, (_, i) => curve.at(i * curve.length / n));
  return samples.map((p, i) => {
    if (!closed && (!i || i === n)) return p;
    const a = samples[(i + n - 1) % n]!, b = samples[closed ? (i + 1) % n : i + 1]!;
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
}

function ribbons(part: Part, size: Spec, step: number, margin: number) {
  const source = part.sources[0];
  if (part.role !== 'stroke' || !source || source.strokeWidthMm < .6 * size.visible) return [];
  const width = source.strokeWidthMm, n = laneCount(width, size, step, margin);
  if (n > 10) return [];
  const pitch = size.pitchMm;
  const space = n > 1 ? Math.min(step * 1.065, (width - margin * 2) / (n - 1)) : 0;
  const lanes: Lane[] = [];
  for (const [group, line] of routes(source.polylines).entries()) {
    const curve = smooth(line, pitch);
    if (curve.length < 4) continue;
    const last = curve.length - 1, closed = !!line.closed;
    const normals = curve.map((_, i) => {
      const a = curve[closed ? (i + last - 1) % (last + 1) : Math.max(0, i - 2)]!, b = curve[closed ? (i + 2) % (last + 1) : Math.min(last, i + 2)]!;
      const t = unit(a, b);
      return { x: -t.y, y: t.x };
    });
    const ends = source.polylines.filter(l=>l.points.length>1).flatMap(l => [l.points[0]!, l.points.at(-1)!]);
    for (let k = 0; k < n; k++) {
      const offset = (k - (n - 1) / 2) * space;
      const points = curve.map((p, i) => move(p, normals[i]!, offset));
      // Extend the inner lanes to the cap of a painted round stroke.
      // Shared junctions have no cap.
      if (!closed) {
        const extension = Math.sqrt(Math.max(0, Math.max(0,width / 2 - margin) ** 2 - offset ** 2));
        const cap = (p: Point) => ends.filter(q => dist(p, q) < .01).length === 1 ? extension : 0;
        points.unshift(move(points[0]!, unit(curve[1]!, curve[0]!), cap(curve[0]!)));
        points.push(move(points.at(-1)!, unit(curve[last - 1]!, curve[last]!), cap(curve[last]!)));
      }
      lanes.push({ points, closed, role: k === 0 || k === n - 1 ? 'primary' : 'fill', group });
    }
  }
  return lanes;
}

// Plan all offsets before sampling any centres. Each level can split
// into separate loops at necks. A paired inner edge follows a hole.
function rings(part: Part, size: Spec, step: number, margin: number) {
  const depth = part.peak.radius + part.field.cell;
  const width = 2 * depth, n = laneCount(width, size, step, margin);
  if (n < 2 || n > 32) return [];
  const gap = Math.min(1.05 * step, (width - 2 * margin) / (n - 1));
  const lanes: Lane[] = [];
  for (let k = 0; k < Math.ceil(n / 2); k++) {
    // Avoid the singular centre of a narrow band. The two sides of
    // a final contour would otherwise occupy the same space.
    const level = margin + k * gap;
    if (depth - level < size.minCentreDistanceMm * .47) break;
    for (const loop of extractContours(part.field, level)) {
      if (loop.length < 3.25 * size.pitchMm) continue;
      const points = smooth({ points: loop.points, closed: true }, size.pitchMm);
      if (!points.length) continue;
      const p = points[0]!;
      const inner = part.holes.some(h => dist(h, p) < h.radius + 2 * size.pitchMm);
      lanes.push({ points, closed: true, role: k ? 'fill' : inner ? 'secondary' : 'primary', group: k });
    }
  }
  if (n % 2) {
    const level = margin + Math.floor(n / 2) * gap;
    for (const path of part.paths) {
      let points: Point[] = [];
      for (let i = 0; i <= path.length; i++) {
        const p = path[i];
        if (p && sampleField(part.field, p.x, p.y) >= level - .22 * gap) { points.push(p); continue }
        if (points.length >= 5) {
          const closed = dist(points[0]!, points.at(-1)!) < step * .7;
          const curve = smooth({ points, closed }, step);
          if (curve.length) lanes.push({ points: curve, closed, role: 'fill', group: Math.floor(n / 2) });
        }
        points = [];
      }
    }
  }
  return lanes;
}

// Each offset gets its own arc length and phase. Compare actual snapped
// chords, including the seam. Crossings defer to the earlier route.
function fit(lanes: Lane[], part: Part, size: Spec, pair: Pair, clearance: Space, pad: number, foreign: (p: Point) => Dot[]) {
  const dots: Dot[] = [], roles: CompositionRole[] = [], lengths: number[] = [];
  const pitch = size.pitchMm, cell = pair.large.pitchMm * 1.5, buckets = new Map<string, Dot[]>();
  const key = (a: number, b: number) => a + ',' + b;
  const clash = (p: Dot) => {
    const x = Math.floor(p.x / cell), y = Math.floor(p.y / cell);
    for (let a = x - 1; a <= x + 1; a++)for (let b = y - 1; b <= y + 1; b++)
      if (buckets.get(key(a, b))?.some(q => !fits(p, q, pair.gap + .001))) return true;
    return false;
  };
  function add(p: Dot, role: CompositionRole) {
    const k = key(Math.floor(p.x / cell), Math.floor(p.y / cell));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(p); dots.push(p); roles.push(role);
  }
  for (const lane of lanes) {
    const { points, closed } = lane;
    const { at, length } = sampler(closed ? [...points, points[0]!] : points);
    const target = Math.round(length / pitch);
    if (target < (closed ? 3 : 1)) continue;
    let best: Dot[] = [], cost = Infinity;
    for (const count of [target, target - 1, target + 1]) {
      if (count < (closed ? 3 : 1) || length / count < size.minCentreDistanceMm + .002) continue;
      for (const phase of closed ? [0, .5] : [0, .25, -.25]) {
        const list: Dot[] = [];
        for (let i = 0; i < (closed ? count : count + 1); i++) {
          const delta = closed ? phase : phase * Math.min(1, i / 5, (count - i) / 5);
          const p = { ...snap(at((i + delta) * length / count)), size, fixed: lane.role !== 'fill' };
          if (!inside(part, p) || clearance(p) < size.visible / 2 + pad || clash(p) ||
            list.slice(-6).some(q => !fits(p, q, pair.gap + .001)) || foreign(p).some(q => !fits(p, q, pair.gap + .001))) continue;
          list.push(p);
        }
        if (closed && list.length > 1 && !fits(list[0]!, list.at(-1)!, pair.gap + .001)) list.pop();
        const penalty = (count + (closed ? 0 : 1) - list.length) + Math.abs(length / pitch - count);
        if (penalty < cost) { best = list; cost = penalty }
      }
      if (cost < .5) break;
    }
    const start = dots.length;
    for (const p of best) if (!clash(p)) add(p, lane.role);
    if (dots.length > start) lengths.push(dots.length - start);
  }
  return { dots, roles, lengths };
}


// In irregular paint an entire replacement can lose terminals. Use the
// planned loops as guides for uninterrupted runs, keeping their ends,
// intervening voids, accents and all unmatched N stones in place.
function follow(lanes: Lane[], part: Part, c: Choice, marks: Landmark[], size: Spec, pair: Pair, clearance: Space, pad: number, foreign: (p: Point) => Dot[]) {
  const dots = c.dots.slice(), id = new Map(c.dots.map((p, i) => [p, i])), near = neighbours(c.dots);
  const used = new Set<Dot>(), lengths: number[] = [];
  const pitch = size.pitchMm;
  for (const lane of lanes) {
    const curve = sampler(lane.closed ? [...lane.points, lane.points[0]!] : lane.points);
    if (curve.length < 4 * pitch) continue;
    const steps = Math.ceil(curve.length / (pitch * .22));
    const nearest = new Map<Dot, { d: number; s: number }>();
    for (let i = 0; i < steps; i++) {
      const s = i * curve.length / steps, p = curve.at(s);
      for (const q of near(p)) {
        if (q.size.id !== size.id || used.has(q)) continue;
        const d = dist(q, p);
        if (d < pitch * .42 && d < (nearest.get(q)?.d ?? Infinity)) nearest.set(q, { d, s });
      }
    }
    const slots = [...nearest].map(([p, v]) => ({ p, ...v })).sort((a, b) => a.s - b.s);
    for (let i = 0; i < slots.length;) {
      let end = i;
      while (end + 1 < slots.length) {
        const gap = (slots[end + 1]!.s - slots[end]!.s) / pitch;
        if (gap < .83 || gap > 1.32) break;
        end++;
      }
      const start = i; i = end + 1;
      if (end - start < 4) continue;
      const first = slots[start]!.s, span = slots[end]!.s - first;
      let changed = 0;
      for (let j = start; j <= end; j++) {
        const { p } = slots[j]!; used.add(p);
        if (j === start || j === end || marks.some(m => dist(m, p) < pitch * 1.1)) continue;
        const aim = curve.at(first + span * (j - start) / (end - start));
        const local = near(p).filter(q => q !== p);
        for (const fraction of [.62, .34, .16]) {
          const q = { ...p, ...snap(move(p, unit(p, aim), Math.min(pitch * .14, dist(p, aim) * fraction))) };
          if (dist(p, q) < .012 || !inside(part, q) || clearance(q) < size.visible / 2 + pad ||
            local.some(v => !fits(q, dots[id.get(v)!]!, pair.gap + .001)) || foreign(q).some(v => !fits(q, v, pair.gap + .001))) continue;
          const a = dots[id.get(slots[j - 1]!.p)!]!, b = slots[j + 1]!.p;
          const score = (r: Dot) => Math.abs(dist(a, r) - dist(b, r)) + .25 * (dist(a, r) + dist(b, r) - dist(a, b));
          if (score(q) + .002 >= score(p)) continue;
          dots[id.get(p)!] = q; changed++; break;
        }
      }
      if (changed) lengths.push(end - start + 1);
    }
  }
  return { dots, lengths };
}

function geometry(dots: Dot[]) {
  return dots.map(p => [p.x, p.y, p.size.id].join(',')).sort().join(';');
}
function shape(dots: Dot[]) {
  const pitches = dots.map(p => p.size.pitchMm).sort((a, b) => a - b);
  return profileOf(dots, pitches[pitches.length >> 1] ?? 1);
}
function profileLoss(value: ReturnType<typeof shape>, goal: ReturnType<typeof family>) {
  return .25 * Math.abs(value.rim - goal.rim) + .25 * Math.abs(value.core - goal.core) + .5 * Math.max(0, goal.run - value.run);
}
function preserves(targets: Landmark[], old: Dot[], next: Dot[], pitch: number) {
  const edge = (p: Point, list: Dot[]) => list.reduce((d, q) => Math.min(d, dist(p, q) - q.size.visible / 2), Infinity);
  return targets.every(p => {
    const before = edge(p, old), after = edge(p, next);
    if (p.kind === 'opening' || p.kind === 'pair' || p.kind === 'notch') return after >= Math.min(before, pitch) - .24;
    return after <= Math.max(.34 * pitch, before + .24);
  });
}

export function planRows(base: Choice[], regions: Region[], targets: Landmark[][], skip: boolean[], pair: Pair, design: Design, clearance: Space) {
  const baseline = base.flatMap(c => c.dots), lookup = neighbours(baseline), owner = new Map<Dot, number>();
  base.forEach((c, i) => c.dots.forEach(p => owner.set(p, i)));
  const area = (list: Dot[]) => list.reduce((s, p) => s + p.size.visible ** 2, 0);
  const loss = distribution(regions.flatMap(r => probes(r.part, pair.small.pitchMm)));
  const goal = family(shape(baseline).sparse), total = area(baseline);
  const mass = regions.reduce((s, r) => s + r.part.peak.area, 0) || 1;
  const proposals = new Map<string, Choice[]>(), ranking: Rating[] = [], seen = new Set<string>();
  function consider(key: string, choices: Choice[], lengths: number[]) {
    const dots = choices.flatMap(c => c.dots), identity = choices.map(c => geometry(c.dots)).join('|');
    if (seen.has(identity)) return;
    seen.add(identity);
    const local = neighbours(dots);
    if (dots.some(p => local(p).some(q => q !== p && !fits(p, q, pair.gap - 1e-8)))) return;
    const weight = area(dots) / total;
    if (key !== 'previous' && (weight < (design === 'coverage' ? .98 : .78) || weight > (design === 'elegant' ? 1.06 : 1.24))) return;
    const balance = loss(dots), beat = rhythm(dots), profile = shape(dots);
    const reference = dots.length < 40 ? 0 : profileLoss(profile, goal);
    const error = choices.reduce((s, c, i) => s + c.grade.error * regions[i]!.part.peak.area, 0) / mass;
    const style = (weight - 1) * (design === 'elegant' ? .14 : design === 'coverage' ? -.18 : 0);
    const cost = error + .85 * balance + .24 * reference + .8 * beat + style + (key === 'previous' ? 0 : .0001);
    proposals.set(key, choices);
    ranking.push({ key, balance, reference, error, beat, cost, removed: 0, run: profile.run, lanes: lengths });
  }
  consider('previous', base, []);
  const variants = new Map<Mode, Choice[]>(), paths = new Map<Mode, number[]>();
  for (const mode of ['ribbon', 'rings', 'breathing'] as const) { variants.set(mode, base.slice()); paths.set(mode, []) }
  const guided = base.slice(), guidedRows: number[] = [];
  const combined = base.slice(), combinedRows: number[] = [];
  let budget = 22000000;
  for (const [i, c] of base.entries()) {
    const { part } = regions[i]!;
    if (skip[i] || c.method === 'locked' || part.role === 'accent' || c.dots.length < 12 || c.dots.length > 3000 || part.field.mask.length > 2200000) continue;
    const samples = probes(part, pair.small.pitchMm), foreign = (p: Point) => lookup(p).filter(q => owner.get(q) !== i);
    const style = family(shape(c.dots).sparse);
    // A single painted source can be broken into many visible pieces by
    // an overpass. Avoid changing the size on just one of these pieces.
    const split = part.sources.some(source => regions.some((r, j) => i !== j && r.part.sources.includes(source)));
    const original = area(c.dots), mirror = reflection(part, c.dots), alone = isolatedCount(c.dots);
    const score = (v: Choice) => v.grade.error + .85 * rhythm(v.dots) + .24 * profileLoss(shape(v.dots), style);
    let best = score(c), bestRows: number[] = [];
    for (const [mode, choices] of variants) {
      if (mode === 'ribbon' && part.role !== 'stroke') continue;
      const airy = mode === 'breathing';
      const pad = pair.small.pitchMm * (airy ? .18 : .045);
      let winning = Infinity, rows: number[] = [];
      for (const size of [pair.small, pair.large]) {
        if (split && c.dots.some(p => p.size.id !== size.id)) continue;
        const pitch = size.pitchMm;
        const step = Math.max(size.minCentreDistanceMm + .045, pitch * style.spacing * (airy ? 1.045 : 1));
        const margin = size.visible / 2 + pad;
        const direct = mode === 'ribbon' || (airy && part.role === 'stroke');
        if (!direct) {
          budget -= part.field.mask.length * Math.ceil(part.peak.radius / step);
          if (budget < 0) continue;
        }
        const lanes = direct ? ribbons(part, size, step, margin) : rings(part, size, step, margin);
        if (!lanes.length || lanes.length > 160 || lanes.reduce((n, l) => n + l.points.length, 0) > 42000) continue;
        if (mode === 'rings' && size.id === (c.after.small >= c.after.large ? pair.small.id : pair.large.id)) {
          const following = follow(lanes, part, c, targets[i]!, size, pair, clearance, pad, foreign);
          if (following.lengths.length) {
            const grade = assess(part, pair, samples, following.dots);
            if (!grade.reason && grade.error <= c.grade.error + .007 && grade.worst <= c.grade.worst + .075 &&
              reflection(part, following.dots) <= mirror + .01 && isolatedCount(following.dots) <= alone) {
              guided[i] = { ...c, dots: following.dots, grade, layout: 'guidedRows' };
              guidedRows.push(...following.lengths);
            }
          }
        }
        const { dots, roles, lengths } = fit(lanes, part, size, pair, clearance, pad, foreign);
        if (!dots.length || dots.length < .48 * c.dots.length || dots.length > 1.95 * c.dots.length ||
          !preserves(targets[i]!, c.dots, dots, pitch)) continue;
        const ratio = area(dots) / original;
        if (ratio < .72 || ratio > 1.36) continue;
        const grade = assess(part, pair, samples, dots);
        if (grade.reason || grade.coverage < c.grade.coverage - .075 || grade.error > c.grade.error + .105 ||
          grade.worst > Math.max(1.46, c.grade.worst + .21) || isolatedCount(dots) > alone || reflection(part, dots) > mirror + .12) continue;
        const trial = { ...c, dots, roles, grade, after: counts(dots, pair), method: size === pair.small ? 'small' as const : 'large' as const, layout: mode };
        const value = score(trial);
        if (value < winning) { winning = value; choices[i] = trial; rows = lengths }
        if (value < best) { best = value; combined[i] = trial; bestRows = lengths }
      }
      paths.get(mode)!.push(...rows);
    }
    combinedRows.push(...bestRows);
  }
  for (const [mode, list] of variants) if (paths.get(mode)!.length) consider(mode, list, paths.get(mode)!);
  if (guidedRows.length) consider('guidedRows', guided, guidedRows);
  if (combinedRows.length) consider('planned', combined, combinedRows);
  ranking.sort((a, b) => a.cost - b.cost);
  return { ranking, proposals };
}
