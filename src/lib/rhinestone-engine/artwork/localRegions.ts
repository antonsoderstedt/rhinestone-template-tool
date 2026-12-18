import type { Point } from '../types/index';
import { dist, sampler, unit, type Part } from './partMap';
import { analyseShape, frame, type ShapeAnalysis } from './shapeAnalysis';
import { extractContours } from './contours';
import { sampleField } from './regionField';
import { probes } from './sizeQuality';

const tau = 2 * Math.PI;
const bearing = (o: Point, p: Point) => Math.atan2(p.y - o.y, p.x - o.x);

// Use concave corners as dividers, never as new outlines. A pair of
// recesses often separates several peaks from a common band. Three or
// more recesses delimit sectors around a junction in the painted region.
function divider(part: Part, shape: ShapeAnalysis, pitch: number) {
  const { origin, notches, tips } = shape;
  if (notches.length === 2) {
    const [a, b] = [notches[0]!, notches[1]!];
    const width = dist(a, b);
    if (width < 2 * pitch) return;
    const { local } = frame({ origin: a, angle: bearing(a, b) });
    const sign = local(origin).y > 0 ? -1 : 1;
    const cap = (p: Point) => {
      const { x, y } = local(p);
      if (sign * y < -.3 * pitch) return 0;
      return x < 0 ? 1 : x > width ? 3 : 2;
    };
    const active = new Set(tips.map(cap));
    return (p: Point) => active.has(cap(p)) ? cap(p) : 0;
  }
  if (notches.length >= 3 && sampleField(part.field, origin.x, origin.y) > pitch) {
    const radius = Math.max(1.25 * pitch, .72 * Math.min(...notches.map(p => dist(origin, p))));
    const angles = notches.map(p => bearing(origin, p)).sort((a, b) => a - b);
    return (p: Point) => {
      if (dist(origin, p) < radius) return 0;
      const a = bearing(origin, p);
      const next = angles.findIndex(v => v > a);
      return next < 0 ? 1 : next + 1;
    };
  }
  if (part.holes.length) return (p: Point) => {
    let best = 2.2 * pitch, zone = 0;
    part.holes.forEach((h, i) => {
      const d = dist(p, h) - h.radius;
      if (d < best) { zone = i + 1; best = d; }
    });
    return zone;
  };
}

function principal(points: Point[], fallback: number) {
  const origin = { x: 0, y: 0 };
  for (const p of points) { origin.x += p.x; origin.y += p.y; }
  origin.x /= points.length;
  origin.y /= points.length;
  let xx = 0, xy = 0, yy = 0;
  for (const p of points) {
    const x = p.x - origin.x, y = p.y - origin.y;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  const angle = Math.hypot(xx - yy, 2 * xy) < .1 * (xx + yy) ? fallback : .5 * Math.atan2(2 * xy, xx - yy);
  const { local } = frame({ origin, angle });
  const reach = points.reduce((m, p) => {
    const q = local(p);
    m.x = Math.max(m.x, Math.abs(q.x));
    m.y = Math.max(m.y, Math.abs(q.y));
    return m;
  }, { x: 0, y: 0 });
  return { origin, angle, reach };
}

export function localRegions(part: Part, pitch: number) {
  if (part.role !== 'fill' || part.field.mask.length > 1200000 || part.holes.length > 12 ||
    part.peak.radius < 1.8 * pitch) return;
  const shape = analyseShape(part.field, pitch);
  if (!shape || shape.notches.length > 12 || shape.tips.length > 32) return;
  const zoneOf = divider(part, shape, pitch);
  if (!zoneOf) return;
  const samples = probes(part, pitch);
  const clusters = new Map<number, Point[]>();
  const seams: Point[] = [];
  const offsets = Array.from({ length: 8 }, (_, i) => ({
    x: .6 * pitch * Math.cos(i * tau / 8), y: .6 * pitch * Math.sin(i * tau / 8)
  }));
  for (const p of samples) {
    const id = zoneOf(p);
    if (!clusters.has(id)) clusters.set(id, []);
    clusters.get(id)!.push(p);
    if (offsets.some(d => {
      const q = { x: p.x + d.x, y: p.y + d.y };
      return zoneOf(q) !== id && sampleField(part.field, q.x, q.y) > 0;
    })) seams.push(p);
  }
  if (clusters.size < 2 || !seams.length) return;
  const zones = [...clusters].map(([id, points]) => ({
    id, ...principal(points, shape.direction), samples: points
  })).sort((a, b) => a.id - b.id);

  // Store the full negative contour, including the narrow ends of an
  // almond-shaped eye that a single inscribed circle would miss.
  const openings = part.holes.length ? extractContours(part.field, 0).slice(1).map(loop => {
    const path = sampler([...loop.points, loop.points[0]!]);
    const n = Math.min(640, Math.max(12, Math.ceil(path.length / (.16 * pitch))));
    return Array.from({ length: n }, (_, i) => path.at(i * path.length / n));
  }) : [];
  const tips = shape.tips.map(p => {
    const i = shape.points.indexOf(p), n = shape.points.length;
    const k = Math.max(2, Math.round(n * .02));
    const a = unit(p, shape.points[(i + n - k) % n]!), b = unit(p, shape.points[(i + k) % n]!);
    return { point: p, inward: unit({ x: 0, y: 0 }, { x: a.x + b.x, y: a.y + b.y }) };
  });
  // Triangular projections can be wider than they are long. Point the
  // rows along the vertex bisector rather than sideways across the cap.
  for (const zone of zones) {
    const peaks = tips.filter(t => zoneOf(t.point) === zone.id);
    if (zone.id && peaks.length === 1) {
      const d = peaks[0]!.inward;
      const angle = Math.atan2(d.y, d.x);
      const { local } = frame({ origin: zone.origin, angle });
      zone.angle = angle;
      for (const point of zone.samples) {
        const q = local(point);
        zone.reach.x = Math.max(zone.reach.x, Math.abs(q.x));
        zone.reach.y = Math.max(zone.reach.y, Math.abs(q.y));
      }
    }
  }
  return { shape, zones, openings, seams, zoneOf, samples, tips };
}
export type LocalRegions = NonNullable<ReturnType<typeof localRegions>>;
