import type { Point } from '../types/index';
import { dist, type Part } from './partMap';
import { type Dot, type Spec } from './sizeQuality';
import { frame, type ShapeAnalysis } from './shapeAnalysis';
import { shapeRows, builder } from './shapeRows';
import { neighbours } from './guidedRows';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { blend } from './flowRows';

// Limits are legal centre positions after reserving the contour and openings.
// Spread most of the residual across all intervals, sharing the rest at the ends.
export function fittedSpan(lo: number, hi: number, pitch: number, min: number) {
  const width = hi - lo;
  if (width < 0) return [];
  const n = Math.min(Math.floor(width / min), Math.round(width / pitch));
  if (!n) return [(lo + hi) / 2];
  const step = Math.min(width / n, pitch + .7 * (width / n - pitch));
  return Array.from({ length: n + 1 }, (_, i) => (lo + hi) / 2 + (i - n / 2) * step);
}

function transverse(part: Part, shape: ShapeAnalysis, core: Spec, rim: Dot[], phase: number) {
  const axis = shape.axes[0];
  const basis = frame(axis ?? { origin: shape.origin, angle: shape.direction + Math.PI / 2 });
  const points = shape.points.map(basis.local);
  const x = points.map(p => p.x), y = points.map(p => p.y);
  const left = Math.min(...y), right = Math.max(...y);
  const top = Math.min(...x), bottom = Math.max(...x);
  const pitch = core.pitchMm;
  const count = Math.ceil((right - left) * 10 / pitch);
  if (!count || count * (bottom - top) / pitch > 70000) return [];
  const b = builder(part, core, axis, true);
  const near = neighbours(rim);
  for (const p of rim) b.place(p, true, p.size);
  const free = (p: Point) => sampleField(part.field, p.x, p.y) >= core.holeDiameterMm / 2 &&
    near(p).every(q => dist(p, q) >= Math.max((core.minCentreDistanceMm + q.size.minCentreDistanceMm) / 2 + .01,
      .46 * (pitch + q.size.pitchMm)));
  for (let u = top + phase * pitch; u <= bottom; u += pitch) {
    let start: number | undefined;
    for (let i = 0; i <= count + 1; i++) {
      const v = left + (right - left) * i / count;
      if (i <= count && free(basis.world(u, v))) {
        start ??= v;
      } else if (start !== undefined) {
        for (const at of fittedSpan(start, v - (right - left) / count, pitch, core.minCentreDistanceMm + .01)) {
          if (!axis || at >= -.05 * pitch) b.place(basis.world(u, at));
        }
        start = undefined;
      }
    }
  }
  return b.dots;
}

// Retain the proven terminal position in a narrow arm. Test the whole pair
// against the mask and neighbouring holes before accepting a new edge.
function pointed(part: Part, shape: ShapeAnalysis, core: Spec, row: Dot[], base: Dot[]) {
  const b = builder(part, core, shape.axes[0], true);
  for (const tip of shape.tips) {
    const anchor = base.reduce((a, p) => dist(tip, p) < dist(tip, a) ? p : a);
    if (dist(anchor, tip) < .8 * anchor.size.pitchMm) b.place(anchor, true, anchor.size);
  }
  // Bridge the tip to the first full row along the deepest part of the arm.
  // Reserve that interval before placing the two sides of the contour.
  for (const p of b.dots.slice()) {
    if (row.some(q => q.fixed && dist(p, q) <= 1.2 * p.size.pitchMm && dist(p, q) > p.size.minCentreDistanceMm)) continue;
    const ring = Array.from({ length: 48 }, (_, i) => {
      const t = i * Math.PI / 24;
      const x = p.x + Math.cos(t) * p.size.pitchMm, y = p.y + Math.sin(t) * p.size.pitchMm;
      return { x, y, depth: sampleField(part.field, x, y) };
    }).sort((a,b) => b.depth - a.depth);
    const inner = ring[0]!;
    if (inner.depth >= p.size.visible / 2 && inner.depth < p.size.pitchMm) b.place(inner, true, p.size);
  }
  for (const fixed of [true, false]) for (const p of row) if (p.fixed === fixed) b.place(p, fixed, p.size);
  return b.dots;
}

// Pull only where a sampled patch of ink is unusually far from any centre.
// The two passes share the existing mirrored, clearance-limited displacement.
function closeVoids(dots: Dot[], shape: ShapeAnalysis, samples: Point[]) {
  const near = neighbours(dots);
  const pockets = samples.filter(p => near(p).every(q => dist(p, q) > .71 * q.size.pitchMm));
  if (!pockets.length) return dots;
  const moved = blend(dots, pockets, shape.axes[0]);
  return dots.map((p, i) => p === moved[i] ? p : { ...p, ...snap({
    x: p.x + .55 * (moved[i]!.x - p.x), y: p.y + .55 * (moved[i]!.y - p.y)
  }) });
}

// A real missing stone must have room on both sides, including its mirror.
// Ignore boundary probes and thin strokes. Limit repairs to local gaps.
function fillPockets(part: Part, shape: ShapeAnalysis, core: Spec, dots: Dot[], samples: Point[]) {
  const near = neighbours(dots);
  const candidates: { p: Point; depth: number }[] = [];
  for (const p of samples) {
    if (sampleField(part.field, p.x, p.y) < core.holeDiameterMm / 2) continue;
    const around = near(p);
    let depth = Infinity, support = 0;
    for (const q of around) {
      const ratio = 2 * dist(p, q) / (q.size.pitchMm + core.pitchMm);
      depth = Math.min(depth, ratio);
      if (ratio < 1.35) support++;
    }
    if (depth > .87 && support >= 3) candidates.push({ p, depth });
  }
  if (!candidates.length) return;
  const b = builder(part, core, shape.axes[0]);
  const basis = shape.axes[0] && frame(shape.axes[0]);
  for (const { p } of candidates.sort((a,b) => b.depth - a.depth).slice(0, 40)) {
    const local = basis?.local(p);
    const batch = basis && local ? [p, basis.world(local.x, -local.y)] : [p];
    if (batch.some(r => near(r).some(q => dist(r,q) < Math.max(.435 * (q.size.pitchMm + core.pitchMm),
        (q.size.minCentreDistanceMm + core.minCentreDistanceMm) / 2 + .01)))) continue;
    if (b.dots.some(q => dist(p, q) < .87 * core.pitchMm)) continue;
    b.place(p);
    if (b.dots.length >= Math.max(2, dots.length * .025)) break;
  }
  if (b.dots.length) return dots.concat(b.dots);
}

export function* fittedLayouts(part: Part, shape: ShapeAnalysis, core: Spec, rim: Spec, base: Dot[], samples: Point[]) {
  const adjusted = closeVoids(base, shape, samples);
  if (adjusted !== base) yield { kind: 'pockets', dots: adjusted };
  if (shape.round) return;
  const filled = fillPockets(part, shape, core, base, samples);
  if (filled) yield { kind: 'repair', dots: filled };
  const contour = shapeRows(part, core, shape, 'balanced', rim).find(s => s.kind === 'contour');
  if (!contour) return;
  const anchored = pointed(part, shape, core, contour.dots, base);
  if (shape.tips.length) {
    yield { kind: 'tips', dots: anchored };
    yield { kind: 'tips', dots: closeVoids(anchored, shape, samples) };
  }
  const edge = anchored.filter(p => p.fixed);
  if (edge.length < 4) return;
  for (const phase of [.25, .75]) {
    const dots = transverse(part, shape, core, edge, phase);
    if (!dots.length) continue;
    yield { kind: 'span', dots };
    yield { kind: 'span', dots: closeVoids(dots, shape, samples) };
  }
}
