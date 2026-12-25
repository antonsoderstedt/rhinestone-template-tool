import type { Layer, Point } from '../project';
import { normalizeClosedPolylines } from '@/src/lib/rhinestone-engine/fill/compositeShape';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';

const error = 'Textbanan är för snäv eller korsar sig själv. Rita en mjukare linje utan öglor.';
export type Guide = {
  points: Point[];
  rotation: number;
  anchor?: Point & { width: number; source: Layer };
};

// The bend lives on a 100 mm chord. Layer coordinates instead denote the
// centre of the painted bounds. Offset and scale before that centre is lost.
export function fitToStroke(guide: Guide, ink: Point & { w: number }) {
  const { anchor, rotation } = guide;
  if (!anchor) throw Error(error);
  const factor = anchor.width / 100;
  const angle = (rotation * Math.PI) / 180;
  const dx = (ink.x - 50) * factor,
    dy = ink.y * factor;
  const width = Math.abs(ink.w - 100) < 1e-8 ? anchor.width : ink.w * factor;
  if (width < 0.01 || width > 1200) throw Error('Texten blir för bred eller för smal. Välj ett annat penseldrag.');
  return {
    width,
    rotation,
    x: anchor.x + Math.cos(angle) * dx - Math.sin(angle) * dy,
    y: anchor.y + Math.sin(angle) * dx + Math.cos(angle) * dy,
  };
}
const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
function unit(a: Point, b: Point) {
  const d = length(a, b);
  if (d < 1e-7) throw Error(error);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}
function crossings(line: Point[]) {
  const side = (a: Point, b: Point, q: Point) => (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
  for (let i = 1; i < line.length; i++)
    for (let j = i + 2; j < line.length; j++) {
      const a = line[i - 1],
        b = line[i],
        c = line[j - 1],
        d = line[j];
      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
        Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
        Math.max(c.y, d.y) < Math.min(a.y, b.y)
      )
        continue;
      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return true;
    }
  return false;
}
function resample(line: Point[], steps: number) {
  const dist = [0];
  for (let i = 1; i < line.length; i++) dist.push(dist[i - 1] + length(line[i], line[i - 1]));
  const total = dist.at(-1)!;
  if (total < 1e-5) throw Error(error);
  let j = 1;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const d = (total * i) / steps;
    while (j < line.length - 1 && d > dist[j]) j++;
    return lerp(line[j - 1], line[j], (d - dist[j - 1]) / (dist[j] - dist[j - 1]));
  });
  return { points, total };
}

// Local centreline on a 100 mm chord. Rotation is a layer property, which
// makes a vertical guide just as editable as a horizontal one.
export function validTextPath(line: Point[]) {
  return (
    Array.isArray(line) &&
    line.length >= 2 &&
    line.length <= 65 &&
    line.every(
      (p, i) =>
        p &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Math.max(Math.abs(p.x), Math.abs(p.y)) <= 350 &&
        (!i || length(p, line[i - 1]) > 1e-5)
    ) &&
    length(line[0], { x: 0, y: 0 }) < 1e-5 &&
    length(line.at(-1)!, { x: 100, y: 0 }) < 1e-5 &&
    !crossings(line)
  );
}

export function textGuide(input: Point[]) {
  const line = input.filter((p, i) => !i || length(p, input[i - 1]) > 1e-6);
  if (line.length < 2 || line.some((p) => !Number.isFinite(p.x + p.y)))
    throw Error('Rita en längre linje eller välj en av mallarna.');
  const a = line[0],
    b = line.at(-1)!;
  const axis = unit(a, b),
    chord = length(a, b);
  const { points: source, total } = resample(line, 48);
  if (total > 3 * chord || crossings(source)) throw Error(error);
  let smooth = source;
  for (let k = 0; k < 12; k++)
    smooth = smooth.map((p, i) =>
      i === 0 || i === 48 ? p : lerp(p, lerp(smooth[i - 1], smooth[i + 1], 0.5), 0.5)
    );
  const points = smooth.map((p) => ({
    x: (100 * ((p.x - a.x) * axis.x + (p.y - a.y) * axis.y)) / chord,
    y: (100 * ((p.y - a.y) * axis.x - (p.x - a.x) * axis.y)) / chord,
  }));
  if (!validTextPath(points)) throw Error(error);
  const rotation = (Math.atan2(axis.y, axis.x) * 180) / Math.PI;
  return { points, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, rotation, width: chord };
}

// Map contour coordinates by arc length and interpolated normals. Reject a
// folded lettering band before it can join strokes or hide a counter.
export function bend(rings: Point[][], line: Point[]) {
  if (!validTextPath(line)) throw Error(error);
  const points = rings.flat();
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const q of points) {
    left = Math.min(left, q.x);
    right = Math.max(right, q.x);
    top = Math.min(top, q.y);
    bottom = Math.max(bottom, q.y);
  }
  if (!(right > left && bottom > top)) throw Error(error);
  const steps = 96;
  const guide = resample(line, steps);
  const spine = guide.points;
  const scale = guide.total / (right - left),
    mid = (top + bottom) / 2;
  const normals = spine.map((p, i) => {
    const u = unit(spine[i - 1] ?? p, spine[i + 1] ?? p);
    return { x: -u.y, y: u.x };
  });
  function at(q: Point) {
    const t = ((q.x - left) * steps) / (right - left);
    const i = Math.max(0, Math.min(steps - 1, Math.floor(t)));
    const c = lerp(spine[i], spine[i + 1], t - i);
    const n = lerp(normals[i], normals[i + 1], t - i);
    return { x: c.x + (q.y - mid) * scale * n.x, y: c.y + (q.y - mid) * scale * n.y };
  }
  const edges = [top, bottom].map((y) => spine.map((_, i) => at({ x: left + ((right - left) * i) / steps, y })));
  for (const edge of edges)
    for (let i = 1; i <= steps; i++) {
      const direction = unit(spine[i - 1], spine[i]);
      const progress = (edge[i].x - edge[i - 1].x) * direction.x + (edge[i].y - edge[i - 1].y) * direction.y;
      if (progress <= (0.025 * guide.total) / steps) throw Error(error);
    }
  if (crossings([...edges[0], ...edges[1].reverse()])) throw Error(error);
  return rings.map((r) =>
    r.flatMap((p, i) => {
      const q = r[(i + 1) % r.length];
      const n = Math.max(1, Math.ceil((steps * Math.abs(q.x - p.x)) / (right - left)));
      return Array.from({ length: n }, (_, j) => at(lerp(p, q, j / n)));
    })
  );
}

export function openingCheck(rings: Point[][], pitch: number, stones?: Point[]) {
  const loops = normalizeClosedPolylines(rings.map((points) => ({ points, closed: true })));
  const openings = loops
    .filter((g) => g.isHole)
    .map(({ bounds: b }) => Math.min(b.maxX - b.minX, b.maxY - b.minY));
  const absent = stones
    ? loops.filter(
        ({ bounds: b, points, isHole }) =>
          !isHole &&
          !stones.some(
            (p) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && pointInPolygon(p, points)
          )
      ).length
    : 0;
  return {
    absent,
    count: openings.length,
    tight: openings.filter((x) => x < pitch).length,
    smallest: openings.length ? Math.min(...openings) : 0,
  };
}
