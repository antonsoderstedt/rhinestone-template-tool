import { dist, type Part } from './partMap';
import { neighbours } from './guidedRows';
import { sampleField, type RegionField } from './regionField';
import { assess, counts, fits, inside, probes, type Pair } from './sizeQuality';
import type { SizeChoice } from './sizeCandidates';
import { snap } from './pathRows';

export type Region = { colour: string; part: Part; options: SizeChoice[] };

// A seam reserve can leave a narrow sliver even when a small stone
// fits the original paint. Keep its centre in the reserved component.
export function accent(part: Part, pair: Pair, paint: RegionField, base: SizeChoice) {
  const p = { ...snap(part.peak), fixed: true, size: pair.small };
  if (part.role !== 'accent' || !inside(part, p) || sampleField(paint, p.x, p.y) < pair.small.visible / 2) return;
  const dots = [p], grade = assess(part, pair, probes(part, pair.small.pitchMm), dots);
  if (grade.reason || grade.worst > 1.8) return;
  const after = counts(dots, pair);
  return { ...base, reason: undefined, grade, dots, after, filtered: after, raw: after };
}

// Work on an independent set of candidates. Every pair, including
// neighbours on the same side, participates in the spacing constraints.
export function reconcile(regions: Region[], pair: Pair, preference: 'small' | 'large' | 'best' | 'mixed') {
  const selected: SizeChoice[] = [];
  for (const region of regions) {
    const feasible = region.options.filter(o => !o.reason && o.dots.length);
    const pick = preference === 'mixed' ? (feasible.find(o => o.method === 'small') ?? feasible[0]) : preference === 'best' ? feasible.sort((a, b) => a.grade.error + a.visual - b.grade.error - b.visual)[0] :
      feasible.find(o => o.method === preference);
    if (!pick || pick.method === 'locked') return;
    selected.push({ ...pick, dots: pick.dots.map(p => ({ ...p })) });
  }
  // Keep a mixed option available when a uniform seam fits but the
  // region-level ranking would otherwise exclude every larger stone.
  if (preference === 'mixed') {
    const alternate = regions.map((r, i) => ({ i, option: r.options.find(o => !o.reason && o.method === 'large' && o.dots.length >= 3) }))
      .filter(t => t.option).sort((a, b) => a.option!.grade.error - b.option!.grade.error)[0];
    if (!alternate) return;
    selected[alternate.i] = { ...alternate.option!, dots: alternate.option!.dots.map(p => ({ ...p })) };
    if (!selected.some(c => c.after.small)) return;
  }
  const dots = selected.flatMap(c => c.dots);
  if (!dots.length || dots.length > 6000) return;
  const original = dots.map(p => ({ ...p }));
  const parts = selected.flatMap((c, i) => c.dots.map(() => regions[i]!.part));
  const near = neighbours(dots), ids = new Map(dots.map((p, i) => [p, i]));
  const links: [number, number][] = [];
  for (const [i, p] of dots.entries()) for (const q of near(p)) {
    const k = ids.get(q)!;
    if (i < k && dist(p, q) < 1.76 * pair.large.pitchMm) links.push([i, k]);
  }
  function move(i: number, x: number, y: number) {
    const p = dots[i]!, part = parts[i]!;
    if (part.role === 'accent') return;
    const next = { ...p, ...snap({ x: p.x + x, y: p.y + y }) };
    if (dist(original[i]!, next) > .34 * p.size.pitchMm || !inside(part, next)) return;
    if (sampleField(part.field, next.x, next.y) < Math.min(.5 * p.size.visible, sampleField(part.field, p.x, p.y))) return;
    Object.assign(p, next);
  }
  for (let pass = 0; pass < 40; pass++) {
    let failures = 0;
    for (const [i, k] of links) {
      const a = dots[i]!, b = dots[k]!;
      if (fits(a, b, pair.gap + .0001)) continue;
      failures++;
      const d = dist(a, b);
      if (!d) return;
      const scale = ((a.size.holeDiameterMm + b.size.holeDiameterMm) / 2 + pair.gap + .008 - d) * .56 / d;
      const x = (a.x - b.x) * scale, y = (a.y - b.y) * scale;
      move(i, x, y); move(k, -x, -y);
    }
    if (!failures) break;
  }
  // Rebuild and verify from the actual output, independent of the solver.
  const check = neighbours(dots);
  if (dots.some(p => check(p).some(q => q !== p && !fits(p, q, pair.gap + .00001)))) return;
  for (const [i, c] of selected.entries()) {
    const part = regions[i]!.part;
    const grade = assess(part, pair, probes(part, pair.small.pitchMm), c.dots);
    if (grade.reason || grade.coverage < c.grade.coverage - .035 || grade.worst > c.grade.worst + .22) return;
    c.grade = grade;
  }
  return selected;
}
