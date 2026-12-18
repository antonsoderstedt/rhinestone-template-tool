import type { Point } from '../types/index';
import type { Region } from './sharedBoundary';
import type { Landmark } from './character';
import type { Design } from './design';
import type { CompositionRole } from './scenePlan';
import type { SizeChoice } from './sizeCandidates';
import { dist } from './partMap';
import { snap } from './pathRows';
import { neighbours, rhythm, reflection } from './guidedRows';
import { isolatedCount } from './composition';
import { assess, counts, fits, inside, probes, type Dot, type Pair } from './sizeQuality';

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
const step = (p: Dot, q: Dot) => 2 * dist(p, q) / (p.size.pitchMm + q.size.pitchMm);
function opposite(p: Point, a: Point, b: Point) {
  return ((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) / (dist(p, a) * dist(p, b) || 1);
}

// Compare the nearest step to the median. Normalize mixed sizes before
// measuring so size contrast alone does not count as a broken line.
export function pattern(dots: Dot[]) {
  const near = neighbours(dots);
  const links = dots.map(p => near(p).filter(q => q !== p).map(q => ({ q, d: step(p, q) })).sort((a, b) => a.d - b.d).slice(0, 9));
  const nn = links.map(list => list[0]?.d ?? Infinity).sort((a, b) => a - b);
  const n = dots.length;
  const pitch = ((nn[(n - 1) >> 1] ?? 1) + (nn[n >> 1] ?? 1)) / 2;
  if (!Number.isFinite(pitch)) return { close: 0, chain: 0, thin: 1 };
  let close = 0, chain = 0, thin = 0;
  for (const [i, list] of links.entries()) {
    const local = list.filter(a => a.d <= 1.23 * pitch);
    if (local.length <= 2) thin++;
    if (Math.abs((list[0]?.d ?? Infinity) / pitch - 1) <= .05) close++;
    if (local.some((a, j) => local.slice(j + 1).some(b => opposite(dots[i]!, a.q, b.q) < -Math.cos(Math.PI / 12)))) chain++;
  }
  return { close: close / n, chain: chain / n, thin: thin / n };
}
// Library medians from scripts/evaluation/calibrateN. Lock the reference
// class to M so deleting a row cannot change the comparison target.
function reference(thin: number) {
  return thin < .25 ? [.8472, .8103] as const : thin < .65 ? [.6604, .6058] as const : [.8099, .6513] as const;
}

// A partition of unity distributes visible disk area over a 5 by 5 grid.
// Compare normalized mass to painted area, including asymmetric designs.
export function distribution(samples: Point[]) {
  let x = Infinity, y = Infinity, u = -Infinity, v = -Infinity;
  for (const p of samples) { x = Math.min(x, p.x); y = Math.min(y, p.y); u = Math.max(u, p.x); v = Math.max(v, p.y) }
  function mass<T extends Point>(points: T[], weight: (p: T) => number) {
    const grid = new Float64Array(25);
    let total = 0;
    for (const p of points) {
      const f = Math.min(4, Math.max(0, 4 * (p.x - x) / (u - x || 1))), g = Math.min(4, Math.max(0, 4 * (p.y - y) / (v - y || 1)));
      const a = Math.min(3, Math.floor(f)), b = Math.min(3, Math.floor(g)), w = weight(p);
      total += w;
      for (let i = a; i <= a + 1; i++)for (let j = b; j <= b + 1; j++) {
        const k = j * 5 + i;
        grid[k] = grid[k]! + w * (1 - Math.abs(f - i)) * (1 - Math.abs(g - j));
      }
    }
    return grid.map(t => t / (total || 1));
  }
  const target = mass(samples, () => 1);
  return (dots: Dot[]) => mass(dots, p => p.size.visible ** 2).reduce((s, w, k) => s + Math.abs(w - target[k]!), 0) / 2;
}

// Remove only entire short connected secondary runs. Every member must
// have surviving support on opposite sides, transverse to the run.
export function omitRows(dots: Dot[], secondary: Set<Dot>, protectedDots: Set<Dot>, limit = Infinity) {
  const near = neighbours(dots), seen = new Set<Dot>(), removed = new Set<Dot>();
  for (const p of secondary) {
    if (seen.has(p)) continue;
    const row = [p]; seen.add(p);
    for (const q of row) for (const r of near(q)) {
      if (!seen.has(r) && secondary.has(r) && step(q, r) < 1.32) { seen.add(r); row.push(r) }
    }
    if (row.length < 2 || row.length > 10 || row.length + removed.size > limit || row.some(q => protectedDots.has(q))) continue;
    if (row.every(q => {
      const others = near(q).filter(r => !secondary.has(r) && step(q, r) < 1.32);
      const links = row.filter(r => r !== q && step(q, r) < 1.32);
      // A boundary in the support classification is not necessarily a
      // row end. Guard continuations into the next role or depth band.
      if (links.length === 1 && others.some(r => opposite(q, links[0]!, r) < -.9)) return false;
      return links.length <= 2 && others.some(a => links.every(r => Math.abs(opposite(q, a, r)) < .7) && others.some(b => opposite(q, a, b) < -.67));
    })) row.forEach(q => removed.add(q));
  }
  return dots.filter(p => !removed.has(p));
}

function edit(c: Choice, i: number, regions: Region[], targets: Landmark[][], pair: Pair, design: Design, mode: 'cadence' | 'open' | 'contrast') {
  const { part } = regions[i]!, { dots, roles } = c;
  if (!roles || dots.length < 12 || dots.length > 3200 || part.role === 'accent') return c;
  const protectedDots = new Set(dots.filter((p, k) => roles[k] === 'primary' || p.lockId !== undefined ||
    targets[i]!.some(q => dist(p, q) < 1.12 * p.size.pitchMm) || part.holes.some(q => dist(p, q) < q.radius + .88 * p.size.pitchMm)));
  // A row immediately backing the main contour can be tagged as fill
  // by M's depth test. Its function depends on the adjacent stones.
  const primary = new Set(dots.filter((_, k) => roles[k] === 'primary'));
  const adjacent = neighbours(dots);
  const support = new Set(dots.filter(p => !primary.has(p) && adjacent(p).some(q => primary.has(q) && step(p, q) < 1.04)));
  const secondary = new Set(dots.filter((_, k) => roles[k] === 'secondary'));
  let list: Dot[], tags = roles;
  if (mode === 'open') {
    const limit = Math.max(2, Math.floor((design === 'elegant' ? .025 : .01) * dots.length));
    list = omitRows(dots, secondary, protectedDots, limit);
    if (list.length === dots.length) list = omitRows(dots, support, protectedDots, limit);
    if (list.length === dots.length || list.length < .93 * dots.length) return c;
    const kept = new Set(list);
    tags = roles.filter((_, k) => kept.has(dots[k]!));
  } else if (mode === 'contrast') {
    // Keep the main line bold. Only tone down a continuous supporting
    // group, never individual scattered stones.
    const near = neighbours(dots);
    const can = new Set(dots.filter(p => p.size.id === pair.large.id && support.has(p) && !protectedDots.has(p)));
    list = dots.map(p => can.has(p) && near(p).some(q => q !== p && can.has(q) && step(p, q) < 1.28) ? { ...p, size: pair.small } : p);
  } else {
    const near = neighbours(dots), ids = new Map(dots.map((p, j) => [p, j]));
    list = dots.slice();
    for (const [j, p] of dots.entries()) {
      if (protectedDots.has(p) || p.fixed) continue;
      const local = near(p).filter(q => q !== p);
      const peers = local.filter(q => q.size.id === p.size.id && roles[ids.get(q)!] === roles[j] && step(p, q) < 1.42);
      let best = -.88, move = p;
      for (const a of peers) for (const b of peers) {
        const cos = opposite(p, a, b);
        if (cos >= best) continue;
        const trial = { ...p, ...snap({ x: .38 * p.x + .31 * (a.x + b.x), y: .38 * p.y + .31 * (a.y + b.y) }) };
        if (dist(p, trial) > .17 * p.size.pitchMm || !inside(part, trial) || local.some(q => !fits(trial, list[ids.get(q)!]!, pair.gap + .00001))) continue;
        best = cos; move = trial;
      }
      if (dist(p, move) > .01) list[j] = move;
    }
  }
  if (list.every((p, j) => p === dots[j]) && list.length === dots.length) return c;
  const after = counts(list, pair);
  if ((c.after.small && !after.small) || (c.after.large && !after.large)) return c;
  const grade = assess(part, pair, probes(part, pair.small.pitchMm), list);
  const slack = mode === 'open' ? .046 : mode === 'contrast' ? .032 : .008;
  if (grade.reason || grade.error > c.grade.error + 1.6 * slack || grade.coverage < c.grade.coverage - slack ||
    grade.worst > Math.max(mode === 'open' ? 1.65 : 1.15, c.grade.worst + .12) ||
    isolatedCount(list) > isolatedCount(dots) || reflection(part, list) > reflection(part, dots) + (mode === 'open' ? .0005 : .018)) return c;
  return { ...c, dots: list, roles: tags, after, grade, layout: (c.layout ? c.layout + '+' : '') + mode };
}

export type Rating = { lanes?: number[]; run?: number; key: string; balance: number; reference: number; beat: number; error: number; removed: number; cost: number };
export function rankDrawings(base: Choice[], others: Map<string, Choice[]>, regions: Region[], targets: Landmark[][], skip: boolean[], pair: Pair, design: Design) {
  const originals = base.flatMap(c => c.dots);
  const loss = distribution(regions.flatMap(r => probes(r.part, pair.small.pitchMm)));
  const [regular, continuous] = reference(pattern(originals).thin);
  const proposals = new Map<string, Choice[]>(), ranking: Rating[] = [];
  const seen = new Set<string>();
  const area = (dots: Dot[]) => dots.reduce((s, p) => s + p.size.visible ** 2, 0);
  const total = area(originals);
  const baselineBeat = rhythm(originals), baselineBalance = loss(originals);
  const samples = regions.reduce((s, r) => s + r.part.peak.area, 0) || 1;
  function consider(key: string, choices: Choice[]) {
    const dots = choices.flatMap(c => c.dots);
    const identity = choices.map(c => c.dots.map(p => [p.x, p.y, p.size.id].join(',')).sort().join(';')).join('|');
    if (seen.has(identity)) return;
    seen.add(identity);
    const beat = key === 'base' ? baselineBeat : rhythm(dots);
    const weight = area(dots) / total;
    if (key !== 'base' && (beat > baselineBeat + .012 || weight < (design === 'coverage' ? .99 : .83) || weight > (design === 'elegant' ? 1.01 : 1.16))) return;
    const balance = loss(dots);
    const { close, chain } = pattern(dots);
    const reference = dots.length < 40 ? 0 : (Math.max(0, regular - close) + Math.max(0, continuous - chain)) / 2;
    const error = choices.reduce((s, c, i) => s + c.grade.error * regions[i]!.part.peak.area, 0) / samples;
    const removed = key === 'open' ? originals.length - dots.length : 0;
    // Never reward deletion alone. In balanced mode it must improve
    // either the distribution of mass or the flow of the remaining rows.
    const clearer = balance < baselineBalance || beat < baselineBeat;
    const relief = removed / originals.length * (design === 'coverage' ? 0 : design === 'elegant' ? 1.55 : clearer ? 1.05 : 0);
    // Reducing size at unchanged centres can leave visible gaps even
    // where globally distributed mass looks better.
    const gaps = key === 'contrast' ? .12 * Math.max(0, beat - baselineBeat) : 0;
    const style = (weight - 1) * (design === 'coverage' ? -.18 : design === 'elegant' ? .14 : 0);
    const cost = error + .85 * balance + .24 * reference + .72 * beat + style + gaps - relief;
    proposals.set(key, choices);
    ranking.push({ key, balance, reference, beat, error, removed, cost });
  }
  consider('base', base);
  for (const key of ['cadence', 'open', 'contrast'] as const) {
    const choices = base.map((c, i) => skip[i] ? c : edit(c, i, regions, targets, pair, design, key));
    if (choices.every((c, i) => c === base[i])) continue;
    const all = choices.flatMap(c => c.dots), near = neighbours(all);
    const owner = new Map<Dot, number>();
    choices.forEach((c, i) => c.dots.forEach(p => owner.set(p, i)));
    if (choices.some((c, i) => c !== base[i] && c.dots.some(p => near(p).some(q => owner.get(q) !== i && !fits(p, q, pair.gap + .00001))))) continue;
    consider(key, choices);
  }
  // Also challenge the first composition with independently planned
  // size assignments. A good global average cannot buy a lost feature.
  for (const [key, choices] of others) {
    if (choices.some((c, i) => {
      const old = base[i]!;
      if (c.dots === old.dots) return false;
      if (skip[i] || c.grade.reason || c.grade.error > old.grade.error + .033 || c.grade.coverage < old.grade.coverage - .022 ||
        c.grade.worst > Math.max(1.08, old.grade.worst + .12) || isolatedCount(c.dots) > isolatedCount(old.dots)) return true;
      const edge = (p: Point, list: Dot[]) => list.reduce((d, q) => Math.min(d, dist(p, q) - q.size.visible / 2), Infinity);
      return targets[i]!.some(p => {
        const diff = edge(p, c.dots) - edge(p, old.dots);
        return (p.kind === 'opening' || p.kind === 'pair' || p.kind === 'notch' ? -diff : diff) > .12;
      });
    })) continue;
    consider(key, choices);
  }
  ranking.sort((a, b) => a.cost - b.cost);
  return { ranking, proposals };
}
