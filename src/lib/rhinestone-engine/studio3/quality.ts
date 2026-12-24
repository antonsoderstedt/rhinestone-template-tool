import type { Dot, Point } from './spacing';

export function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Measure the actual holes in one visible layer, including both mirrored copies.
 * The cut length is the circumference sum in mm, excluding tool travel. */
export function placementStats(dots: readonly Dot[]) {
  let diameterSum = 0,
    largest = 0;
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  let best = Infinity;
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    diameterSum += d.d;
    largest = Math.max(largest, d.d);
    left = Math.min(left, d.x);
    right = Math.max(right, d.x);
    top = Math.min(top, d.y);
    bottom = Math.max(bottom, d.y);
    if (i) {
      const p = dots[i - 1];
      best = Math.min(best, Math.hypot(p.x - d.x, p.y - d.y) - (d.d + p.d) / 2);
    }
  }
  const cutLength = Math.PI * diameterSum;
  if (dots.length < 2) return { cutLength, minimumGap: null };
  // Dividing the field into k² < n cells guarantees one pair no farther
  // apart than the cell diagonal. Add the largest diameter for unequal sizes.
  // Any pair closer than the bound lies in the same or an adjacent bucket.
  const k = Math.floor(Math.sqrt(dots.length - 1));
  const bound = Math.min(best, Math.hypot(right - left, bottom - top) / k);
  const side = Math.max(0.001, bound + largest);
  type Cell = { diameter: number; items: Dot[] };
  const index = new Map<number, Map<number, Cell>>();
  for (const p of dots) {
    if (best <= -largest) break;
    const x = Math.floor(p.x / side),
      y = Math.floor(p.y / side);
    for (let i = -1; i <= 1; i++) {
      const row = index.get(x + i);
      if (!row) continue;
      for (let j = -1; j <= 1; j++) {
        const cell = row.get(y + j);
        if (!cell || best + (p.d + cell.diameter) / 2 <= 0) continue;
        for (const q of cell.items) {
          const width = (p.d + q.d) / 2;
          const dx = p.x - q.x,
            dy = p.y - q.y;
          if (best + width <= 0 || dx * dx + dy * dy >= (best + width) ** 2) continue;
          best = Math.sqrt(dx * dx + dy * dy) - width;
        }
      }
    }
    const row = index.get(x) ?? new Map<number, Cell>();
    const cell = row.get(y) ?? { diameter: 0, items: [] };
    cell.items.push(p);
    cell.diameter = Math.max(cell.diameter, p.d);
    row.set(y, cell);
    index.set(x, row);
  }
  return { cutLength, minimumGap: best };
}
