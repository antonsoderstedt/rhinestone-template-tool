import { bounds, gap, type Layer, type Point } from '../project';
import { dotBounds, type Entry } from '../scene';
import type { Zone } from '../preview/ground';

type Box = Point & { w: number; h: number };
type Axis = keyof Point;
export type SnapGuide =
  | { axis: Axis; value: number }
  | { axis: Axis; gap: number; spans: [number, number][]; at: number };
type Result = Point & { guides: SnapGuide[]; name?: string };

// Cache the real projected artwork bounds once per drag, including hole radii.
// Moving members follow alter(). On a mirrored drag only reflected copies
// travel in the pointer's direction. Never target the moving group's originals.
export function targets(entries: Entry[], layer: Layer, mirror: boolean, ids?: readonly string[]) {
  const corners: Point[] = [],
    others: Box[] = [];
  for (const entry of entries) {
    const l = entry.layer;
    if (l.hidden || l.side !== layer.side || l.kind === 'fabric') continue;
    const moving = ids ? ids.includes(l.id) : l.id === layer.id || (layer.group && l.group === layer.group && !l.locked);
    for (const reflected of l.pair ? [false, true] : [false]) {
      if (moving && reflected !== mirror) continue;
      const n = entry.local.length;
      const b =
        l.material === 'vinyl'
          ? bounds(entry.vinyl[Number(reflected)]?.rings.flat() ?? [])
          : dotBounds(entry.dots.slice(reflected ? n : 0, reflected ? 2 * n : n));
      if (!b.w || !b.h) continue;
      if (moving)
        corners.push({ x: b.x - b.w / 2, y: b.y - b.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
      else others.push(b);
    }
  }
  return { start: layer, mirror, box: corners.length ? bounds(corners) : undefined, others };
}

type Context = ReturnType<typeof targets>;
const half = (b: Box, axis: Axis) => (axis === 'x' ? b.w : b.h) / 2;

export function magnet(
  position: Point,
  context: Context,
  face: Point,
  zones: Zone[],
  tolerance: number
): Result {
  const { start, box, mirror, others } = context;
  const result: Result = { ...position, guides: [] };
  if (!box || tolerance <= 0) return result;
  const sign = mirror ? -1 : 1;
  const moving = { ...box, x: box.x + sign * (position.x - start.x), y: box.y + position.y - start.y };
  let nearest: Zone | undefined,
    radius = tolerance * 2;
  for (const zone of zones) {
    const distance = Math.hypot(zone[1] - moving.x, zone[2] - moving.y);
    if (distance < radius) {
      nearest = zone;
      radius = distance;
    }
  }
  if (nearest) {
    const [name, x, y] = nearest;
    return {
      x: position.x + sign * (x - moving.x),
      y: position.y + y - moving.y,
      name,
      guides: [
        { axis: 'x', value: x },
        { axis: 'y', value: y },
      ],
    };
  }
  for (const axis of ['x', 'y'] as const) {
    const cross = axis === 'x' ? 'y' : 'x';
    const r = half(moving, axis);
    let best: SnapGuide | undefined,
      shift = Infinity;
    function match(delta: number, guide: SnapGuide) {
      if (Math.abs(delta) <= tolerance && Math.abs(delta) < Math.abs(shift)) {
        best = guide;
        shift = delta;
      }
    }
    match(face[axis] - moving[axis], { axis, value: face[axis] });
    let left = -Infinity,
      right = Infinity;
    for (const b of others) {
      for (const edge of [0, -1, 1]) {
        const value = b[axis] + edge * half(b, axis);
        match(value - (moving[axis] + edge * r), { axis, value });
      }
      if (Math.abs(b[cross] - moving[cross]) >= half(b, cross) + half(moving, cross)) continue;
      if (b[axis] < moving[axis]) left = Math.max(left, b[axis] + half(b, axis));
      else right = Math.min(right, b[axis] - half(b, axis));
    }
    if (Number.isFinite(left) && Number.isFinite(right)) {
      const distance = (right - left - 2 * r) / 2;
      if (distance >= gap)
        match((right + left) / 2 - moving[axis], {
          axis,
          at: moving[cross],
          gap: distance,
          spans: [
            [left, left + distance],
            [right - distance, right],
          ],
        });
    }
    if (best) {
      result[axis] += shift * (axis === 'x' ? sign : 1);
      result.guides.push(best);
    }
  }
  return result;
}
