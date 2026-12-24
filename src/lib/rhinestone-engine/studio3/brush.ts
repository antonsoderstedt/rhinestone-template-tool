import { seededRandom } from '../allOver/allOverShapes';
import { placements, reserve, type BrushOptions, type Dot, type Point } from './spacing';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const interpolate = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Trim corners by a physical distance so sparse pointer events preserve the gesture. */
function smooth(points: Point[], closed: boolean, radius: number) {
  if (points.length < 3) return points;
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!closed && (i === 0 || i === points.length - 1)) {
      out.push(p);
      continue;
    }
    const a = points[(i + points.length - 1) % points.length],
      b = points[(i + 1) % points.length];
    const start = interpolate(p, a, Math.min(0.5, radius / distance(p, a)));
    const end = interpolate(p, b, Math.min(0.5, radius / distance(p, b)));
    out.push(start);
    for (const t of [0.25, 0.5, 0.75]) {
      out.push(interpolate(interpolate(start, p, t), interpolate(p, end, t), t));
    }
    out.push(end);
  }
  return out;
}

/** Evenly redistribute residual length over a full curve, including its closing seam. */
export function samples(
  points: Point[],
  closed: boolean,
  pitch: number,
  limit: number,
  fade = false,
  attempts = 2,
): Point[] {
  if (!points.length || limit <= 0) return [];
  const path = closed ? [...points, points[0]] : points;
  const lengths = path.slice(1).map((p, i) => distance(p, path[i]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.min(limit, Math.max(1, Math.floor(total / (pitch * (fade ? 1.6 : 1))) + (closed ? 0 : 1)));
  if (count === 1) return [points[0]];
  const result: Point[] = [];
  let segment = 0,
    offset = 0;
  for (let i = 0; i < count; i++) {
    const t = i / (closed ? count : count - 1);
    const target = total * (fade ? (t + 0.6 * t * t) / 1.6 : t);
    while (segment < lengths.length - 1 && offset + lengths[segment] < target) offset += lengths[segment++];
    const fraction = Math.min(1, (target - offset) / (lengths[segment] || 1));
    result.push(
      !closed && i === count - 1 ? path.at(-1)! : interpolate(path[segment], path[segment + 1], fraction),
    );
  }
  // Arc length overstates the direct clearance on a bend. One fewer
  // sample usually fixes a ring that would otherwise lose alternate holes.
  if (attempts > 0 && count > 3) {
    let tight = 0;
    for (let i = closed ? 0 : 1; i < count; i++) {
      if (distance(result[i], result[(i + count - 1) % count]) < pitch - 1e-9) tight++;
    }
    if (tight > count / 10) return samples(points, closed, pitch, count - 1, fade, attempts - 1);
  }
  return result;
}

function offsetTrack(points: Point[], closed: boolean, offset: () => number) {
  return points.map((p, i) => {
    const a = points[i - 1] ?? (closed ? points.at(-1)! : p);
    const b = points[i + 1] ?? (closed ? points[0] : p);
    const span = distance(a, b);
    const n = offset();
    return span ? { x: p.x - (n * (b.y - a.y)) / span, y: p.y + (n * (b.x - a.x)) / span } : p;
  });
}

export function brush(input: readonly Point[], options: BrushOptions): Dot[] {
  const { place, dots, primary, secondary, gap, seed, maxCount } = placements(options);
  const { style } = options;
  if (!input.length) return [];
  if (input.length > 24000 || input.some((p) => !(Math.max(Math.abs(p.x), Math.abs(p.y)) <= 10000)))
    throw new RangeError('Kontrollera linjens punkter.');
  const closed = !!options.closed && style !== 'line';
  const mixed = style === 'mixed';
  const pitch = (mixed ? (primary.d + secondary.d) / 2 : primary.d) + gap + reserve;
  const path = [input[0]];
  const raw = style === 'raw' || style === 'line';
  if (style !== 'line') {
    for (const p of input.slice(1, -1)) {
      if (distance(path.at(-1)!, p) > (raw ? 1e-6 : pitch * 0.25)) path.push(p);
    }
  }
  const last = input.at(-1)!;
  if (distance(path.at(-1)!, last) > 1e-6 && (!closed || distance(path[0], last) > 1e-6)) path.push(last);
  const curve = raw ? path : smooth(path, closed, pitch);
  if (style === 'double') {
    // The two offset curves have different lengths. Sample them
    // independently to avoid halving the density on the inner track.
    const axis = samples(curve, closed, pitch / 3, 40000, false, 0);
    for (const direction of [-1, 1]) {
      const track = offsetTrack(axis, closed, () => direction * pitch * 0.51);
      const budget = direction === -1 ? Math.ceil(maxCount / 2) : maxCount - dots.length;
      for (const p of samples(track, closed, pitch, budget)) place(p);
    }
  } else {
    const points = samples(curve, closed, pitch, maxCount, style === 'fade');
    const random = seededRandom(seed);
    const track = style === 'scatter' ? offsetTrack(points, closed, () => (random() - 0.5) * pitch * 3) : points;
    track.forEach((p, i) => place(p, mixed && i % 2 ? secondary : primary));
  }
  return dots;
}
