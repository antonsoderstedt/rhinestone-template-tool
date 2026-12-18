import type { Point, StoneSizeId } from '../types/index';
import { getRecommendedHoleDiameter, getRecommendedCenterDistance, getMinimumCenterDistance } from '../profiles/materialProfiles';
import { getStoneSizeProfile } from '../profiles/stoneSizes';
import { minimumHoleGap } from '../quality/artworkQuality';
import { dist, type Part } from './partMap';
import { sampleField } from './regionField';
import { snap } from './pathRows';

export function spec(id: StoneSizeId, profile?: string) {
  const holeDiameterMm = getRecommendedHoleDiameter(id, profile);
  return {
    id, holeDiameterMm, pitchMm: getRecommendedCenterDistance(id, profile),
    minCentreDistanceMm: getMinimumCenterDistance(holeDiameterMm / 2, holeDiameterMm / 2, profile),
    visible: getStoneSizeProfile(id).stoneDiameterMm
  };
}
export type Spec = ReturnType<typeof spec>;
export type Pair = { small: Spec; large: Spec; gap: number };
export type Dot = Point & { size: Spec; fixed: boolean; lockId?: string };
export function counts(dots: readonly Dot[], pair: Pair) {
  const small = dots.filter(p => p.size.id === pair.small.id).length;
  return { small, large: dots.length - small };
}
export function fits(a: Dot, b: Dot, gap: number) {
  return dist(a, b) >= (a.size.holeDiameterMm + b.size.holeDiameterMm) / 2 + gap;
}
export function inside(part: Part, p: Dot) {
  return sampleField(part.field, p.x, p.y) > 0 && part.holes.every(h => dist(h, p) >= h.radius + p.size.visible / 2);
}
export function probes(part: Part, pitch: number) {
  const { cell, mask, cols, rows, originX, originY } = part.field;
  const step = Math.max(1, Math.floor(pitch / (4 * cell)));
  const list: Point[] = [];
  for (let r = 1; r < rows; r += step)for (let c = 1; c < cols; c += step) {
    if (mask[r * cols + c]) list.push({ x: originX + (c + .5) * cell, y: originY + (r + .5) * cell });
  }
  if (!list.length) list.push(part.peak);
  return list;
}

// A mixed layout has two different target steps. Find the best normalised
// distance, not just the closest centre. A separate disk check measures spill.
export function assess(part: Part, pair: Pair, samples: Point[], dots: Dot[]) {
  const cells = new Map<number, Dot[]>(), scale = pair.large.pitchMm * 2;
  const key = (x: number, y: number) => y * 100000 + x;
  let spill = 0;
  for (const p of dots) {
    const k = key(Math.floor(p.x / scale), Math.floor(p.y / scale));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(p);
    spill += Math.max(0, p.size.visible / 2 - sampleField(part.field, p.x, p.y) - part.field.cell) / p.size.visible;
  }
  let misses = 0, worst = 0, total = 0;
  let focus: Point = samples[0]!;
  for (const p of samples) {
    const x = Math.floor(p.x / scale), y = Math.floor(p.y / scale);
    let best = 4;
    for (let j = y - 1; j <= y + 1; j++)for (let i = x - 1; i <= x + 1; i++) {
      const bucket = cells.get(key(i, j));
      if (bucket) for (const d of bucket) {
        const ratio = ((p.x - d.x) ** 2 + (p.y - d.y) ** 2) / (d.size.pitchMm ** 2);
        if (ratio < best) best = ratio;
      }
    }
    if (best > .75 ** 2) misses++;
    if (best > worst) { focus = p; worst = best; }
    total += best;
  }
  const coverage = 1 - misses / samples.length;
  const minGap = minimumHoleGap(dots.map(p => ({ center: p, holeDiameterMm: p.size.holeDiameterMm })));
  // Endpoints are constraints only on a measured, open band. Stroke
  // crossings and broad fills can have additional medial branches.
  const lost = part.role === 'band' && part.ends.some(e => !dots.some(p => dist(e, p) <= p.size.pitchMm));
  const reason = !dots.length ? 'empty' : minGap < pair.gap - 1e-8 ? 'spacing' : dots.some(p => !inside(part, p)) ? 'opening-or-mask' : lost ? 'terminal' : undefined;
  return {
    reason, coverage, worst: Math.sqrt(worst) / .75, focus: { x: focus.x, y: focus.y },
    error: total / samples.length + 1 - coverage + .4 * spill / Math.max(1, dots.length), minGap: Number.isFinite(minGap) ? minGap : null
  };
}
export type Grade = ReturnType<typeof assess>;
export function better(a: Grade, b: Grade) {
  if (a.reason) return false;
  if (b.reason) return true;
  return a.worst < b.worst - 1e-8 || (Math.abs(a.worst - b.worst) < 1e-8 && a.error < b.error - 1e-8);
}

// Trials are immutable. Never move a contour, a protected row or a lock.
// Only accept a strictly better valid state. A failed trial is discarded.
export function repair(part: Part, pair: Pair, samples: Point[], initial: Dot[], canAddSmall: boolean) {
  let dots = initial, grade = assess(part, pair, samples, dots), rounds = 0, stale = 0;
  const before = grade;
  while (!grade.reason && grade.worst > 1 && rounds < 6 && stale < 2) {
    const target = grade.focus;
    rounds++;
    let trial: Dot[] | undefined;
    const add = { ...snap(target), size: pair.small, fixed: false };
    if (canAddSmall && sampleField(part.field, add.x, add.y) >= pair.small.holeDiameterMm / 2 &&
      inside(part, add) && dots.every(d => fits(add, d, pair.gap))) trial = [...dots, add];
    else {
      const near = dots.filter(d => !d.fixed && dist(d, target) < pair.large.pitchMm * 1.5).sort((a, b) => dist(a, target) - dist(b, target));
      for (const p of near) {
        const f = stale ? .055 : .12;
        const next = { ...p, ...snap({ x: p.x + (target.x - p.x) * f, y: p.y + (target.y - p.y) * f }) };
        if (sampleField(part.field, next.x, next.y) < p.size.holeDiameterMm / 2 || !inside(part, next) ||
          dots.some(q => q !== p && !fits(next, q, pair.gap))) continue;
        trial = dots.map(q => q === p ? next : q); break;
      }
    }
    if (trial) {
      const score = assess(part, pair, samples, trial);
      if (better(score, grade)) { dots = trial; grade = score; stale = 0; continue; }
    }
    stale++;
  }
  return { dots, grade, before, rounds };
}
