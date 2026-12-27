import type { contourClearance, Ring } from './silhouetteFill';

type Obstacle = readonly [number, number, number];
export interface BudgetOptions {
  w: number;
  h: number;
  d: number;
  gap: number;
  minimumGap: number;
  seed: number;
  cap: number;
  top: number;
  bottom: number;
  obstacles: readonly Obstacle[];
  /** Garment and photo vertices relative to the centre of the active zone, in mm. */
  rings: readonly Ring[] | null;
  margin: number;
}

// Work in the garment plane across all sheets. A seed always ranks the same
// lattice sites, even when the cap changes. This function can run in isolation.
export function solveBudget5(
  { w, h, d, gap, minimumGap, seed, cap, top, bottom, obstacles, rings, margin }: BudgetOptions,
  contour: typeof contourClearance
): [number, number][][] {
  if (
    ![w, h, d, gap, minimumGap, seed, cap, top, bottom, margin].every(Number.isFinite) ||
    d <= 0 ||
    minimumGap < 0 ||
    gap < minimumGap ||
    Math.max(w, h) > 1600 ||
    d > 30 ||
    obstacles.length > 150000 ||
    obstacles.some(([x, y, r]) => !Number.isFinite(x + y + r) || r <= 0 || r > 30) ||
    cap < 1 ||
    cap > 50000 ||
    !Number.isInteger(cap) ||
    margin < 0
  )
    return [];
  const hash = (col: number, row: number) => {
    let n = seed ^ Math.imul(col + 1, 0x68e31da4) ^ Math.imul(row + 1, 0xb5297a4d);
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const inside = rings ? contour(rings, d / 2 + margin + 0.002) : () => true;
  const cell = obstacles.reduce((m, p) => Math.max(m, p[2]), d) + gap + 0.01,
    bins = new Map<number, Obstacle[]>();
  for (const p of obstacles) {
    const k = Math.floor(p[0] / cell) * 65536 + Math.floor(p[1] / cell);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k)!.push(p);
  }
  function room(x: number, y: number) {
    if (!bins.size) return true;
    const k = Math.floor(x / cell) * 65536 + Math.floor(y / cell);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const candidates = bins.get(k + 65536 * i + j);
        if (candidates)
          for (const [a, b, r] of candidates)
            if ((x - a) ** 2 + (y - b) ** 2 < ((r + d) / 2 + gap + 0.002) ** 2) return false;
      }
    return true;
  }
  const pitch = d + gap + 0.006,
    dy = pitch * Math.sqrt(0.75),
    nr = Math.floor((h - d) / dy) + 1,
    nc = Math.floor((w - d) / pitch) + 1;
  if (nr < 1 || nc < 1 || nr * nc > 350000) return [];
  const candidates: [number, number, number, number][] = [];
  for (let j = 0; j < nr; j++) {
    const y = (j - (nr - 1) / 2) * dy,
      t = nr > 1 ? j / (nr - 1) : 0.5,
      n = nc - (nc > 1 ? j % 2 : 0);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * pitch;
      if ((nc > 1 || !(j % 2)) && inside(x, y) && room(x, y)) candidates.push([x, y, t, hash(i, j)]);
    }
  }
  return [0.66, 0.83, 1].map((factor, id) => {
    const exponent = [2.5, 1.35, 0.76][id],
      ranked: [number, number, number][] = [];
    for (const [x, y, t, v] of candidates) {
      const blend = top >= bottom ? (1 - t) ** exponent : t ** exponent;
      const weight = (Math.min(top, bottom) + Math.abs(top - bottom) * blend) / 100;
      if (v < weight) ranked.push([x, y, v / weight]);
    }
    // Apply the cap by rank, never by row or per sheet.
    ranked.sort((a, b) => a[2] - b[2]);
    ranked.length = Math.min(
      ranked.length,
      Math.max(1, Math.floor(cap * factor)),
      Math.ceil(ranked.length * factor)
    );
    return ranked.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([x, y]): [number, number] => [x, y]);
  });
}
