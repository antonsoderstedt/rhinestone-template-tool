import type { Entry } from './scene';
import { clamp } from './project';

type Box = { x: number; y: number; w: number; h: number };

function free({ x, y, w, h }: Box, size: Pick<Box, 'w' | 'h'>, occupied: Box[]) {
  if (x - w / 2 < 26 || x + w / 2 > size.w - 6 || y - h / 2 < 80 || y + h / 2 > size.h - 70) return false;
  return occupied.every(
    (b) => Math.abs(x - b.x) >= (w + b.w) / 2 + 4 || Math.abs(y - b.y) >= (h + b.h) / 2 + 4
  );
}

// In screen pixels. Keep the ruler strip and permanent top/bottom controls
// clear and omit the floating duplicate when the canvas has no free space.
export function actionPlacement(
  size: Pick<Box, 'w' | 'h'>,
  items: Box[],
  avoid: Box[],
  count: number
): Box | undefined {
  if (
    !items.some(
      ({ x, y, w, h }) => x + w / 2 > 0 && x - w / 2 < size.w && y + h / 2 > 0 && y - h / 2 < size.h
    )
  )
    return;
  const w = count * 36 + 8,
    h = 44;
  const left = Math.min(...items.map((b) => b.x - b.w / 2));
  const right = Math.max(...items.map((b) => b.x + b.w / 2));
  const top = Math.min(...items.map((b) => b.y - b.h / 2));
  const bottom = Math.max(...items.map((b) => b.y + b.h / 2));
  const centre = clamp((left + right) / 2, 28 + w / 2, size.w - w / 2 - 8);
  const middle = clamp((top + bottom) / 2, 84 + h / 2, size.h - h / 2 - 74);
  const places = [
    [centre, top - h / 2 - 9],
    [centre, bottom + h / 2 + 9],
    [right + w / 2 + 9, middle],
    [left - w / 2 - 9, middle],
    [centre, bottom + h / 2 + 42],
    [centre, top - h / 2 - 42],
  ];
  const occupied = [...items, ...avoid];
  for (const [x, y] of places) {
    const box = { x, y, w, h };
    if (free(box, size, occupied)) return box;
  }
}

type Props = {
  count: number;
  entries: Entry[];
  ids: readonly string[];
  size: { w: number; h: number };
  dx: number;
  dy: number;
  scale: number;
  axis: number;
};

export function overlayPlacement({ count, entries, ids, size, dx, dy, scale, axis }: Props) {
  const items: Box[] = [],
    avoid: Box[] = [];
  let locked = false;
  for (const entry of entries) {
    const l = entry.layer;
    if (l.kind === 'fabric') continue;
    const selected = ids.includes(l.id);
    if (selected && l.locked) locked = true;
    const angle = (l.rotation * Math.PI) / 180,
      c = Math.abs(Math.cos(angle)),
      s = Math.abs(Math.sin(angle));
    const w = Math.max(20, entry.width * scale) + 10;
    const h = Math.max(20, entry.height * scale) + 10;
    const x = dx + l.x * scale,
      y = dy + l.y * scale;
    const box = { x, y, w: w * c + h * s, h: w * s + h * c };
    (selected ? items : avoid).push(box);
    if (l.pair) (selected ? items : avoid).push({ ...box, x: dx + (2 * axis - l.x) * scale });
    if (selected && ids.length === 1 && !l.locked) {
      const radius = h / 2 + 23;
      avoid.push({ x: x + radius * Math.sin(angle), y: y - radius * Math.cos(angle), w: 16, h: 16 });
    }
  }
  let dimensions: Box | undefined;
  if (ids.length === 1 && items.length) {
    const active = items[0];
    const center = clamp(active.x, 90, size.w - 68);
    const places = [
      [center, active.y + active.h / 2 + 19],
      [center, active.y - active.h / 2 - 50],
      [active.x - active.w / 2 - 72, active.y],
      [active.x + active.w / 2 + 72, active.y],
    ];
    const occupied = [...items, ...avoid];
    dimensions = places.map(([x, y]) => ({ x, y, w: 124, h: 26 })).find((b) => free(b, size, occupied));
    dimensions ??= { x: center, y: clamp(places[0][1], 50, size.h - 56), w: 124, h: 26 };
    avoid.push(dimensions);
  }
  const actions = count && !locked ? actionPlacement(size, items, avoid, count) : undefined;
  return { dimensions, actions };
}
