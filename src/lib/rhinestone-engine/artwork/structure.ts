import { dist, sampler, type Part } from './partMap';
import { junctionPaths, neighbours, rhythm } from './guidedRows';
import { snap } from './pathRows';
import { assess, counts, fits, inside, probes, type Dot, type Spec, type Pair } from './sizeQuality';
import { isolatedCount } from './composition';
import type { SizeChoice } from './sizeCandidates';

// Join real stroke intersections across SVG elements. Keep every branch's
// original path order and divide its entire arc between shared anchors.
export function throughRows(part: Part, size: Spec): Dot[] {
  if (!part.sources.length || part.sources.some(s => !s.stroke || s.fill || s.strokeWidthMm > size.pitchMm * 1.45)) return [];
  const lines = part.sources.flatMap(s => s.polylines).map(l => ({ points: l.closed ? [...l.points, l.points[0]!] : l.points }));
  const split = junctionPaths(lines);
  if (split.length === lines.length || split.length > 120) return [];
  const anchors = new Map<string, Dot>();
  const add = (p: { x: number; y: number }) => ({ ...snap(p), size, fixed: true });
  for (const l of split) for (const p of [l.points[0]!, l.points.at(-1)!]) {
    const d = add(p);
    anchors.set(d.x + ',' + d.y, d);
  }
  const out = [...anchors.values()];
  if (out.some((p, i) => !inside(part, p) || out.slice(0, i).some(q => dist(p, q) < size.minCentreDistanceMm + .003))) return [];
  for (const line of split) {
    const arc = sampler(line.points);
    if (arc.length > size.pitchMm * 1600) return [];
    const count = Math.max(1, Math.round(arc.length / (size.pitchMm * 1.035)));
    let found = false;
    for (const n of [count, count - 1, count + 1, count - 2]) {
      if (n < 1 || arc.length / n > size.pitchMm * 1.35 || arc.length / n < size.minCentreDistanceMm) continue;
      const lane: Dot[] = [];
      for (let j = 1; j < n; j++) {
        const p = add(arc.at(j * arc.length / n));
        const close = (q: Dot) => dist(p, q) < size.minCentreDistanceMm + .003;
        if (!inside(part, p) || out.some(close) || lane.some(close)) break;
        lane.push(p);
      }
      if (lane.length === n - 1) { out.push(...lane); found = true; break; }
    }
    if (!found || out.length > 2200) return [];
  }
  return out;
}

// Support repeated components even when paths were merged on import.
// Validate the actual visible masks under translation, reflection or rotation.
export function matchMask(a: Part, b: Part) {
  const f = a.field, g = b.field;
  if (a.holes.length !== b.holes.length || f.cell !== g.cell || a.role === 'accent' || b.role === 'accent' ||
    Math.abs(a.peak.area - b.peak.area) > .025 * a.peak.area) return;
  for (const swap of [false, true]) {
    if ((swap ? f.rows : f.cols) !== g.cols || (swap ? f.cols : f.rows) !== g.rows) continue;
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      let miss = 0; const max = .018 * a.peak.area / (f.cell * f.cell);
      for (let i = 0; i < f.mask.length && miss <= max; i++) {
        const x = i % f.cols, y = Math.floor(i / f.cols);
        const u = swap ? y : x, v = swap ? x : y;
        if (f.mask[i] !== g.mask[(sy > 0 ? v : g.rows - 1 - v) * g.cols + (sx > 0 ? u : g.cols - 1 - u)]) miss++;
      }
      if (miss > max) continue;
      return (p: { x: number; y: number }) => {
        const x = p.x - f.originX, y = p.y - f.originY, u = swap ? y : x, v = swap ? x : y;
        return snap({ x: g.originX + (sx > 0 ? u : g.cols * g.cell - u), y: g.originY + (sy > 0 ? v : g.rows * g.cell - v) });
      };
    }
  }
}

export function reflectPairs(part: Part, pair: Pair, input: Dot[]) {
  if (input.some(d => d.lockId !== undefined) || input.length < 4 || input.length > 2400) return input;
  const { field: f } = part;
  const out = input.map(d => ({ ...d }));
  let changed = false;
  for (const vertical of [true, false]) {
    let diff = 0;
    for (let i = 0; i < f.mask.length; i++)if (f.mask[i]) {
      const x = i % f.cols, y = Math.floor(i / f.cols);
      if (!f.mask[vertical ? y * f.cols + f.cols - 1 - x : (f.rows - 1 - y) * f.cols + x]) diff++;
    }
    if (diff * f.cell * f.cell > .028 * part.peak.area) continue;
    const axis = vertical ? 'x' : 'y', sum = vertical ? 2 * f.originX + f.cols * f.cell : 2 * f.originY + f.rows * f.cell;
    const mirror = (p: Dot) => ({ ...p, [axis]: sum - p[axis] });
    const near = neighbours(out), used = new Set<Dot>();
    for (const p of out) {
      if (used.has(p) || p[axis] >= sum / 2) continue;
      const target = mirror(p);
      const q = near(target).filter(d => d.size.id === p.size.id && d[axis] > sum / 2 && !used.has(d))
        .sort((a, b) => dist(a, target) - dist(b, target))[0];
      if (!q || dist(q, target) > .36 * p.size.pitchMm || dist(q, target) < .01) continue;
      const b = { ...q, ...snap({ x: (target.x + q.x) / 2, y: (target.y + q.y) / 2 }) };
      const a = { ...p, ...snap(mirror(b)) };
      if (!inside(part, a) || !inside(part, b) || !fits(a, b, pair.gap + .002)) continue;
      const clear = (next: Dot, old: Dot) => near(next).every(r => r === p || r === q ||
        (fits(next, r, pair.gap + .002) && dist(next, r) + 1e-8 >= Math.min(dist(old, r), (next.size.visible + r.size.visible) / 2 + 1.201)));
      if (!clear(a, p) || !clear(b, q)) continue;
      Object.assign(p, a); Object.assign(q, b); used.add(p); used.add(q); changed = true;
    }
  }
  return changed ? out : input;
}

type Choice = SizeChoice & { layout?: string };
export function refineStructure(part: Part, pair: Pair, choice: Choice, repeat?: Dot[]): Choice {
  const dots = choice.dots;
  if (choice.method === 'locked' || part.role === 'accent' || dots.length > 2400 || dots.length < 4) return choice;
  const mono = dots.every(p => p.size.id === dots[0]!.size.id);
  const rows = mono ? throughRows(part, dots[0]!.size) : [];
  const options: [string, Dot[]][] = [];
  if (repeat) options.push(['repeat', repeat]);
  if (rows.length) options.push(['crossing', rows]);
  const sym = reflectPairs(part, pair, dots);
  if (sym !== dots) options.push(['mirror', sym]);
  if (!options.length) return choice;
  const samples = probes(part, pair.small.pitchMm);
  for (const [name, list] of options) {
    const after = counts(list, pair);
    if (Boolean(after.small) !== Boolean(choice.after.small) || Boolean(after.large) !== Boolean(choice.after.large)) continue;
    const grade = assess(part, pair, samples, list);
    if (grade.reason || grade.minGap !== null && grade.minGap < pair.gap + .00001 ||
      grade.coverage < choice.grade.coverage - .008 || grade.worst > choice.grade.worst + .08 ||
      grade.error > choice.grade.error + .006 || rhythm(list) > rhythm(dots) + .012 ||
      isolatedCount(list) > isolatedCount(dots)) continue;
    return { ...choice, dots: list, grade, after, layout: name };
  }
  return choice;
}
