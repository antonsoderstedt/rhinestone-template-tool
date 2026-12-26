import { seededRandom } from '../allOver/allOverShapes';
import { brush, samples } from './brush';
import { segmentDistance } from './quality';
import { placements, reserve, type BrushOptions, type Point } from './spacing';

export type Tool = 'free' | 'line' | 'arc' | 'oval' | 'scatter' | 'dot' | 'seam';
export type Guard = Point & { r: number };
export type Settings = {
  smoothing?: number;
  bend?: number;
  edge?: number;
  rows?: number;
  flank?: 1 | -1;
  radius?: number;
  heart?: boolean;
  guards?: Guard[];
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (v: number, min: number, max: number) => v >= min && v <= max;
const valid = (p: Point) => !!p && Math.max(Math.abs(p.x), Math.abs(p.y)) <= 10000;
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

export function snapTrace(tool: Tool, points: Point[], shift: boolean) {
  const a = points[0],
    b = points.at(-1)!;
  if (points.length < 2 || !['oval', 'arc', 'line'].includes(tool)) return points;
  if (!shift || tool === 'arc') return [a, b];
  const x = b.x - a.x,
    y = b.y - a.y;
  if (tool === 'oval') {
    const size = Math.max(Math.abs(x), Math.abs(y));
    return [a, { x: a.x + (x < 0 ? -size : size), y: a.y + (y < 0 ? -size : size) }];
  }
  const angle = (Math.round((Math.atan2(y, x) * 12) / Math.PI) * Math.PI) / 12,
    length = distance(a, b);
  // A tiny cosine residue would turn a vertical row into a zero-width layer.
  const axis = (v: number) => (Math.abs(v) < 1e-10 ? 0 : v * length);
  return [a, { x: a.x + axis(Math.cos(angle)), y: a.y + axis(Math.sin(angle)) }];
}

/** Refit a paused stroke in its local frame. Leave complex outlines untouched. */
export function holdShape(
  points: Point[],
  pitch: number
): { tool: 'oval' | 'line' | 'arc'; points: Point[]; bend?: number } | undefined {
  if (points.length < 4) return;
  const a = points[0],
    b = points.at(-1)!,
    dx = b.x - a.x,
    dy = b.y - a.y;
  const length = distance(a, b);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  const r = (right - left + bottom - top) / 4,
    center = { x: (left + right) / 2, y: (top + bottom) / 2 };
  if (
    r > pitch * 1.35 &&
    length < Math.max(2 * pitch, r * 0.46) &&
    points.every((p) => Math.abs(distance(center, p) - r) < 0.38 * r)
  )
    return {
      tool: 'oval',
      points: [
        { x: center.x - r, y: center.y - r },
        { x: center.x + r, y: center.y + r },
      ],
    };
  if (length < 2.5 * pitch) return;
  let aa = 0,
    ab = 0;
  const coords = points.map((p) => {
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length ** 2;
    const h = ((p.x - a.x) * dy - (p.y - a.y) * dx) / length ** 2;
    const scale = 4 * t * (1 - t);
    ab += h * scale;
    aa += scale ** 2;
    return { t, h, scale };
  });
  const bend = clamp(Math.round((100 * ab) / (aa || 1)), -100, 100);
  if (coords.some((q) => q.t < -0.12 || q.t > 1.12 || Math.abs(q.h - (q.scale * bend) / 100) > 0.13)) return;
  return { tool: Math.abs(bend) < 5 ? 'line' : 'arc', points: [a, b], bend };
}

function smooth(trace: Point[], pitch: number, amount: number) {
  if (trace.length < 3 || !amount) return trace;
  let pts = samples(trace, false, Math.min(1.5, pitch * 0.3), 12000, false, 0);
  const r = Math.max(1, Math.ceil(amount * 0.11));
  for (let i = 0; i < 2; i++)
    pts = pts.map((p, j) => {
      const w = Math.min(r, j, pts.length - 1 - j);
      if (!w) return p;
      let x = 0,
        y = 0;
      for (let k = -w; k <= w; k++) {
        const weight = (w + 1 - Math.abs(k)) / (w + 1) ** 2;
        x += pts[j + k].x * weight;
        y += pts[j + k].y * weight;
      }
      return { x, y };
    });
  return pts.length > 1 ? pts : trace;
}

function arc(a: Point, b: Point, bend: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  return Array.from({ length: 121 }, (_, i) => {
    const t = i / 120,
      f = (4 * t * (1 - t) * bend) / 100;
    return { x: a.x + dx * t + dy * f, y: a.y + dy * t - dx * f };
  });
}

function offset(path: Point[], mm: number) {
  const row = path.map((p, i) => {
    const a = path[i - 1] ?? p,
      b = path[i + 1] ?? p,
      len = distance(a, b) || 1;
    return { x: p.x - (mm * (b.y - a.y)) / len, y: p.y + (mm * (b.x - a.x)) / len };
  });
  // A chord across a convex corner cuts into the seam allowance. Round the
  // offset join around the middle guide instead, preserving its full distance.
  const a = path[119],
    mid = path[120],
    b = path[121];
  const ux = mid.x - a.x,
    uy = mid.y - a.y,
    vx = b.x - mid.x,
    vy = b.y - mid.y;
  const start = Math.atan2(uy, ux),
    turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  if (turn * mm < 0)
    row.splice(
      120,
      1,
      ...Array.from({ length: 25 }, (_, i) => {
        const angle = start + (turn * i) / 24;
        return { x: mid.x - mm * Math.sin(angle), y: mid.y + mm * Math.cos(angle) };
      })
    );
  return row;
}

function heart(o: Point, x: number, y: number, flank: number, pitch: number) {
  return Array.from({ length: 160 }, (_, i) => {
    const t = (2 * Math.PI * i) / 160,
      u = 4 * Math.sin(t) ** 3;
    const v =
      ((20 - 13 * Math.cos(t) + 5 * Math.cos(2 * t) + 2 * Math.cos(3 * t) + Math.cos(4 * t)) / 4) * flank;
    return { x: o.x + pitch * (u * x - v * y), y: o.y + pitch * (u * y + v * x) };
  });
}

export function geometry(tool: Tool, trace: Point[], conf: BrushOptions & Settings) {
  const { smoothing = 65, bend = 25, edge = 6, rows = 2, flank = 1, radius = 8, guards = [] } = conf;
  if (
    !trace.length ||
    trace.length > 12000 ||
    !trace.every(valid) ||
    !between(smoothing, 0, 100) ||
    !between(bend, -100, 100) ||
    !between(edge, 0, 50) ||
    !between(radius, 1, 100) ||
    !Number.isInteger(rows) ||
    !between(rows, 1, 3) ||
    Math.abs(flank) !== 1 ||
    guards.length > 1024 ||
    !guards.every((g) => valid(g) && between(g.r, 0.1, 100))
  )
    throw Error('Kontrollera linjen, antalet rader och skyddet.');
  const { dots, place, primary, gap, maxCount, seed } = placements(conf);
  const pitch = primary.d + gap + reserve;
  const a = trace[0],
    b = trace.at(-1)!,
    dx = b.x - a.x,
    dy = b.y - a.y;
  let path = trace;
  if (tool === 'seam') {
    if (trace.length !== 3) return { path, dots };
    const sign = (Math.abs(dx) >= Math.abs(dy) ? dx : dy) < 0 ? -1 : 1;
    const dist = Math.max(edge, primary.d / 2 + gap);
    path = [...arc(a, trace[1], bend * sign), ...arc(trace[1], b, bend * sign).slice(1)];
    const lay = (pt: Point) => {
      if (guards.some((g) => distance(pt, g) < g.r + primary.d / 2)) return;
      // Concave corners can cross back over the source. Test the entire centreline.
      if (path.some((p, i) => i > 0 && segmentDistance(pt, path[i - 1], p) < dist - 0.01)) return;
      place(pt);
    };
    for (let i = 0; i < rows; i++) {
      const row = offset(path, (dist + i * pitch) * sign * flank);
      samples(row, false, pitch, maxCount - dots.length).forEach(lay);
      if (i === rows - 1 && conf.heart) {
        const len = Math.hypot(dx, dy) || 1;
        samples(
          heart(row[Math.floor(row.length / 2)], (sign * dx) / len, (sign * dy) / len, flank, pitch),
          true,
          pitch,
          maxCount - dots.length
        ).forEach(lay);
      }
    }
    return { path, dots };
  }
  if (tool === 'scatter') {
    const random = seededRandom(seed);
    const anchors = samples(trace, false, pitch / 2, 12000, false, 0);
    // Draw a pass along the whole gesture before adding density to the strip.
    for (let i = 0; i < Math.min(12, Math.ceil(radius / pitch)); i++) {
      for (const q of anchors) {
        const t = random() * Math.PI * 2,
          r = radius * Math.sqrt(random());
        place({ x: q.x + r * Math.cos(t), y: q.y + r * Math.sin(t) });
        if (dots.length === maxCount) return { path, dots };
      }
    }
    return { path, dots };
  }
  if (tool === 'arc') path = arc(a, b, bend);
  if (tool === 'line') path = [a, b];
  if (tool === 'oval')
    path = Array.from({ length: 240 }, (_, i) => {
      const t = (2 * Math.PI * i) / 240;
      return { x: a.x + (dx * (1 + Math.cos(t))) / 2, y: a.y + (dy * (1 + Math.sin(t))) / 2 };
    });
  if (tool === 'free') path = smooth(trace, pitch, smoothing);
  if (tool === 'dot') path = [b];
  const closed = tool === 'oval' || (tool === 'free' && trace.length > 8 && distance(a, b) < 1.4 * pitch);
  return { path, dots: brush(path, { ...conf, closed }) };
}
