import type { Polyline, PolylinePoint as Point } from '../path/polyline';
import { dist, type Part } from './partMap';
import { snap } from './pathRows';
import { fits, inside, type Dot, type Pair } from './sizeQuality';
import { sampleField } from './regionField';

// Only actual intersections of thin, open paths become shared anchors.
// Parallel, coincident and closed paths keep their original interpretation.
export function junctionPaths(paths: Polyline[]) {
  if (paths.reduce((n, l) => n + l.points.length, 0) > 700) return paths;
  const segments = paths.flatMap((l, i) => l.closed ? [] : l.points.slice(1).map((b, j) => ({ i, j, a: l.points[j]!, b })));
  const cuts = paths.map(() => new Set<number>());
  for (const [k, s] of segments.entries()) for (let n = k + 1; n < segments.length; n++) {
    const t = segments[n]!;
    if (t.i === s.i && Math.abs(t.j - s.j) <= 1) continue;
    const x = s.b.x - s.a.x, y = s.b.y - s.a.y, u = t.b.x - t.a.x, v = t.b.y - t.a.y;
    const det = x * v - y * u;
    if (Math.abs(det) < .3 * Math.hypot(x, y) * Math.hypot(u, v) || !det) continue;
    const dx = t.a.x - s.a.x, dy = t.a.y - s.a.y;
    const a = (dx * v - dy * u) / det, b = (dx * y - dy * x) / det;
    if (a < 0 || b < 0 || a > 1 || b > 1) continue;
    cuts[s.i]!.add(s.j + a); cuts[t.i]!.add(t.j + b);
    if (cuts[s.i]!.size > 64 || cuts[t.i]!.size > 64) return paths;
  }
  return paths.flatMap((l, i) => {
    const pts = l.points;
    const splits = [...cuts[i]!].filter(n => n > 0 && n < pts.length - 1).sort((a, b) => a - b);
    if (!splits.length) return [l];
    const result: Polyline[] = [];
    let start = 0, first = pts[0]!;
    for (const end of [...splits, pts.length - 1]) {
      const j = Math.floor(end), a = pts[j]!, b = pts[j + 1] ?? a;
      const last = { x: a.x + (end - j) * (b.x - a.x), y: a.y + (end - j) * (b.y - a.y) };
      const points = [first, ...pts.slice(Math.floor(start) + 1, Math.ceil(end)), last];
      if (points.length > 2 || dist(first, last) > .002) result.push({ points });
      first = last; start = end;
    }
    return result;
  });
}

export function neighbours(dots: Dot[]) {
  const cells = new Map<string, Dot[]>();
  let step = 1;
  for (const p of dots) step = Math.max(step, 1.8 * p.size.pitchMm);
  for (const p of dots) {
    const k = Math.floor(p.x / step) + ',' + Math.floor(p.y / step);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(p);
  }
  return (p: Point) => {
    const x = Math.floor(p.x / step), y = Math.floor(p.y / step), near: Dot[] = [];
    for (let i = x - 1; i <= x + 1; i++)for (let j = y - 1; j <= y + 1; j++) {
      const list = cells.get(i + ',' + j); if (list) near.push(...list);
    }
    return near;
  };
}

// Local opposite neighbours indicate a continuing row. Use normalised
// steps so a deliberate size change need not look like a break.
export function rhythm(dots: Dot[]) {
  const near = neighbours(dots);
  let loss = 0;
  for (const p of dots) {
    const links = near(p).filter(q => q !== p).map(q => {
      const d = dist(p, q) || .00001;
      return { x: (q.x - p.x) / d, y: (q.y - p.y) / d, step: 2 * d / (q.size.pitchMm + p.size.pitchMm) };
    }).filter(a => a.step < 1.65);
    if (!links.length) { loss += 1; continue; }
    let best = .38;
    for (const a of links) for (const b of links) {
      const angle = 1 + a.x * b.x + a.y * b.y;
      if (angle < .22) best = Math.min(best, Math.abs(a.step - b.step) + .35 * angle + .3 * Math.abs((a.step + b.step) / 2 - 1));
    }
    loss += links.length === 1 ? .15 : best;
  }
  return loss / Math.max(1, dots.length);
}

// Use reflection only when sampled source pixels support it.
export function reflection(part: Part, dots: Dot[]) {
  const { cols, rows, originX, cell, mask } = part.field;
  let ink = 0, different = 0;
  const stride = Math.max(1, Math.ceil(Math.sqrt(rows * cols / 1600)));
  for (let j = 0; j < rows; j += stride)for (let i = 0; i < cols; i += stride) {
    if (!mask[j * cols + i]) continue;
    ink++; if (!mask[j * cols + cols - 1 - i]) different++;
  }
  if (ink < 20 || different > .035 * ink) return 0;
  const near = neighbours(dots);
  let loss = 0;
  for (const p of dots) {
    const image = { x: 2 * originX + cols * cell - p.x, y: p.y };
    let best = 1;
    for (const q of near(image)) if (q.size.id === p.size.id) best = Math.min(best, dist(q, image) / p.size.pitchMm);
    loss += best;
  }
  return loss / Math.max(1, dots.length);
}

// Add a small construction margin before the final exact checks. Never
// change a user lock. The offsets are local to the proposal under construction.
export function settle(part: Part, pair: Pair, input: Dot[]) {
  if (input.some(p => p.lockId !== undefined)) return input;
  const dots = input.map(p => ({ ...p })), near = neighbours(dots);
  for (const p of dots) {
    const around = near(p).filter(q => q !== p);
    const close = around.find(q => !fits(p, q, pair.gap + .0001));
    if (!close) continue;
    const theta = Math.atan2(p.y - close.y, p.x - close.x);
    for (const angle of [0, .5, -.5, 1, -1]) {
      const move = snap({ x: p.x + .003 * Math.cos(theta + angle), y: p.y + .003 * Math.sin(theta + angle) });
      const trial = { ...p, ...move };
      if (inside(part, trial) && around.every(q => fits(trial, q, pair.gap + .0001))) { Object.assign(p, move); break; }
    }
  }
  return dots;
}

// Rebalance the seam between a contour and the free interior. Freeze
// contours, maintain visible clearance and require lower local pitch error.
export function smoothSeam(part: Part, pair: Pair, dots: Dot[]) {
  const out = dots.map(p => ({ ...p })), near = neighbours(out);
  for (const p of out) {
    if (p.fixed || p.lockId !== undefined) continue;
    const around = near(p).filter(q => q !== p);
    const links = around.filter(q => dist(p, q) < .66 * (p.size.pitchMm + q.size.pitchMm));
    if (links.length < 2 || !links.some(q => q.fixed || q.size.id !== p.size.id)) continue;
    let dx = 0, dy = 0;
    const energy = (a: Point) => links.reduce((sum, q) => sum + (dist(a, q) - (q.size.pitchMm + p.size.pitchMm) / 2) ** 2, 0);
    for (const q of links) {
      const d = dist(p, q) || .001, weight = (1 - (q.size.pitchMm + p.size.pitchMm) / (2 * d)) / links.length;
      dx += weight * (q.x - p.x); dy += weight * (q.y - p.y);
    }
    const f = Math.min(1, .18 / (Math.hypot(dx, dy) || 1));
    const next = { ...p, ...snap({ x: p.x + f * dx, y: p.y + f * dy }) };
    if (energy(next) < energy(p) && inside(part, next) && sampleField(part.field, next.x, next.y) >= p.size.holeDiameterMm / 2 &&
      around.every(q => fits(next, q, pair.gap + .002))) Object.assign(p, next);
  }
  return out;
}
