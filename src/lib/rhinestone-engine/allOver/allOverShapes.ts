/**
 * The point generators behind the all-over patterns that are not a plain lattice: parallel and wavy lines, rows that follow the edge, rings that
 * thin out from the centre (or from the edge), and the "accent" stones (a few larger or smaller stones among the others).
 *
 * Pure and deterministic. Lengths in millimetres, in the area's own frame: (0, 0) is its top left corner, x runs right and y runs down.
 */

export type Point = { x: number; y: number };

/** A small seeded generator (mulberry32), so a "random" choice is the same every time for a seed. */
export function seededRandom(seed: number): () => number {
  let a = (seed | 0) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bridson's Poisson-disc sampling: random points, none closer than `radius`, spread evenly. */
export function scatterPoints(width: number, height: number, radius: number, random: () => number): Point[] {
  const cell = radius / Math.SQRT2;
  const cols = Math.max(1, Math.ceil(width / cell) + 1);
  const rows = Math.max(1, Math.ceil(height / cell) + 1);
  const grid = new Int32Array(cols * rows).fill(-1);
  const points: Point[] = [];
  const active: number[] = [];
  const insert = (p: Point) => {
    points.push(p);
    grid[Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)] = points.length - 1;
    active.push(points.length - 1);
  };
  const far = (p: Point) => {
    const cx = Math.floor(p.x / cell);
    const cy = Math.floor(p.y / cell);
    for (let y = Math.max(0, cy - 2); y <= Math.min(rows - 1, cy + 2); y++) {
      for (let x = Math.max(0, cx - 2); x <= Math.min(cols - 1, cx + 2); x++) {
        const index = grid[y * cols + x]!;
        if (index >= 0 && Math.hypot(points[index]!.x - p.x, points[index]!.y - p.y) < radius) return false;
      }
    }
    return true;
  };
  insert({ x: random() * width, y: random() * height });
  while (active.length > 0) {
    const pick = Math.floor(random() * active.length);
    const base = points[active[pick]!]!;
    let placed = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle = random() * Math.PI * 2;
      const distance = radius * (1 + random());
      const candidate = { x: base.x + Math.cos(angle) * distance, y: base.y + Math.sin(angle) * distance };
      if (candidate.x < 0 || candidate.y < 0 || candidate.x > width || candidate.y > height) continue;
      if (!far(candidate)) continue;
      insert(candidate);
      placed = true;
      break;
    }
    if (!placed) active.splice(pick, 1);
  }
  // Sorted, so the order of the stones does not depend on the order they were found in.
  return points.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Drops every point that is nearer than `minDistance` to a point kept before it. The first of two clashing points stays, so the result only
 * depends on the order of the input. Used so a pattern with bends, corners or rings can never put two holes too close. A hair of margin (0.5 micron
 * more than the minimum) keeps the rounding of a stone's position from ever bringing a pair under it.
 */
export function enforceMinDistance(points: readonly Point[], minDistance: number): Point[] {
  return enforceMinDistanceIndexed(points, minDistance).map((i) => points[i]!);
}

/** As `enforceMinDistance`, but returns the indexes of the points that stay, so something kept alongside the points (a group) can follow them. */
export function enforceMinDistanceIndexed(points: readonly Point[], minDistance: number): number[] {
  if (!(minDistance > 0)) return points.map((_, i) => i);
  // The bucket must span the rounding reserve as well. Two candidates
  // separated by slightly over minDistance can otherwise land two cells apart.
  const cell = minDistance + 5e-4;
  const buckets = new Map<string, Point[]>();
  const kept: number[] = [];
  const key = (cx: number, cy: number) => `${cx},${cy}`;
  for (let index = 0; index < points.length; index++) {
    const p = points[index]!;
    const cx = Math.floor(p.x / cell);
    const cy = Math.floor(p.y / cell);
    let clash = false;
    for (let dy = -1; dy <= 1 && !clash; dy++) {
      for (let dx = -1; dx <= 1 && !clash; dx++) {
        for (const q of buckets.get(key(cx+dx, cy+dy)) ?? []) {
          if (Math.hypot(q.x - p.x, q.y - p.y) < cell) {
            clash = true;
            break;
          }
        }
      }
    }
    if (clash) continue;
    kept.push(index);
    const k = key(cx, cy);
    const list = buckets.get(k);
    if (list) list.push(p);
    else buckets.set(k, [p]);
  }
  return kept;
}

const EPS = 1e-9;
const inside = (p: Point, width: number, height: number) => p.x >= -EPS && p.y >= -EPS && p.x <= width + EPS && p.y <= height + EPS;

/**
 * Parallel lines of stones. `angleDeg` is the direction of the lines (0 = across the page, 90 = down it); `gap` is the distance between two
 * lines and `pitch` the distance between stones along a line. With `amplitude` above 0 the lines are waves (`wavelength` long). The first line
 * lies along the edge, so an across or down pattern starts at the edge rather than a stray distance in.
 */
export function linePoints(width: number, height: number, pitch: number, gap: number, angleDeg: number, amplitude = 0, wavelength = 40): Point[] {
  const angle = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // Along the lines (s) and across them (u), measured on the four corners of the area.
  const corners: Point[] = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: 0, y: height }, { x: width, y: height }];
  const s = corners.map((c) => c.x * dx + c.y * dy);
  const u = corners.map((c) => -c.x * dy + c.y * dx);
  const sMin = Math.min(...s);
  const sMax = Math.max(...s);
  const uMin = Math.min(...u);
  const uMax = Math.max(...u);
  // A wave swings by `amplitude` either way, so lines just outside the area still bring stones in.
  const reach = Math.abs(amplitude);
  const points: Point[] = [];
  const snap = (value: number) => Math.round(value * 1e6) / 1e6;
  for (let across = uMin - reach; across <= uMax + reach + EPS; across += gap) {
    for (let along = sMin; along <= sMax + EPS; along += pitch) {
      const bend = amplitude === 0 ? 0 : amplitude * Math.sin((2 * Math.PI * along) / wavelength);
      const v = across + bend;
      const p = { x: snap(along * dx - v * dy), y: snap(along * dy + v * dx) };
      if (inside(p, width, height)) points.push(p);
    }
  }
  return points.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** `rows` rows of stones following the edge of the area inwards, `pitch` apart along a row and between rows. */
export function borderPoints(width: number, height: number, pitch: number, rows: number): Point[] {
  const points: Point[] = [];
  for (let row = 0; row < rows; row++) {
    const inset = row * pitch;
    const w = width - 2 * inset;
    const h = height - 2 * inset;
    if (w < -EPS || h < -EPS) break;
    if (w <= EPS && h <= EPS) {
      points.push({ x: width / 2, y: height / 2 });
      break;
    }
    const perimeter = w <= EPS || h <= EPS ? 2 * Math.max(w, h) : 2 * (w + h);
    const count = Math.max(1, Math.floor(perimeter / pitch));
    const step = perimeter / count;
    // Every second row is shifted half a step, so the rows interlock instead of lining up.
    const shift = row % 2 === 1 ? step / 2 : 0;
    for (let i = 0; i < count; i++) {
      const d = (i * step + shift) % perimeter;
      let x: number;
      let y: number;
      if (d <= w) { x = d; y = 0; }
      else if (d <= w + h) { x = w; y = d - w; }
      else if (d <= 2 * w + h) { x = w - (d - w - h); y = h; }
      else { x = 0; y = h - (d - 2 * w - h); }
      points.push({ x: inset + x, y: inset + y });
    }
  }
  return points;
}

/**
 * Concentric rings round the middle of the area. With `from: 'center'` the stones are closest at the middle and thin out to `ratio` times as
 * wide at the corners; with `from: 'edge'` it is the other way round (a vignette: dense at the edge, open in the middle).
 */
export function radialPoints(width: number, height: number, pitch: number, ratio: number, from: 'center' | 'edge', minCentre: number): Point[] {
  const cx = width / 2;
  const cy = height / 2;
  const reach = Math.hypot(cx, cy);
  const spacingAt = (r: number) => {
    const t = reach > 0 ? Math.min(1, r / reach) : 0;
    const u = from === 'center' ? t : 1 - t;
    return pitch * (1 + (ratio - 1) * u);
  };
  const points: Point[] = [{ x: cx, y: cy }];
  let r = Math.max(minCentre, spacingAt(0) * 0.866);
  let ring = 0;
  while (r <= reach + spacingAt(reach)) {
    const s = spacingAt(r);
    const count = Math.max(6, Math.floor((2 * Math.PI * r) / s));
    // Every second ring is turned half a step so the stones of neighbouring rings stagger.
    const phase = ring % 2 === 1 ? Math.PI / count : 0;
    for (let k = 0; k < count; k++) {
      const a = phase + (2 * Math.PI * k) / count;
      const p = { x: Math.round((cx + r * Math.cos(a)) * 1e6) / 1e6, y: Math.round((cy + r * Math.sin(a)) * 1e6) / 1e6 };
      if (inside(p, width, height)) points.push(p);
    }
    r += Math.max(minCentre, s * 0.866);
    ring++;
  }
  return points.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Chooses which points become accent stones: about `share` of them, chosen at random for the seed, then thinned so no two accents sit nearer
 * than `minGap`. Returns a flag per point.
 */
export function pickAccents(points: readonly Point[], share: number, minGap: number, random: () => number): boolean[] {
  const flags = points.map(() => false);
  if (!(share > 0)) return flags;
  const chosen: number[] = [];
  const buckets = new Map<string, number[]>();
  const key = (cx: number, cy: number) => `${cx},${cy}`;
  points.forEach((p, i) => {
    if (random() >= share) return;
    const cx = Math.floor(p.x / minGap);
    const cy = Math.floor(p.y / minGap);
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (const j of buckets.get(key(x, y)) ?? []) {
          if (Math.hypot(points[j]!.x - p.x, points[j]!.y - p.y) < minGap) return;
        }
      }
    }
    chosen.push(i);
    const k = key(cx, cy);
    const list = buckets.get(k);
    if (list) list.push(i);
    else buckets.set(k, [i]);
  });
  for (const i of chosen) flags[i] = true;
  return flags;
}

/** How far in from each side of the area no stone centre may sit (mm): a seam, a hem or a strap. */
export interface KeepClear {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function keepClearOf(style: { keepClearLeftMm?: number; keepClearRightMm?: number; keepClearTopMm?: number; keepClearBottomMm?: number }): KeepClear | null {
  const one = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const keep = { left: one(style.keepClearLeftMm), right: one(style.keepClearRightMm), top: one(style.keepClearTopMm), bottom: one(style.keepClearBottomMm) };
  return keep.left + keep.right + keep.top + keep.bottom > 0 ? keep : null;
}

/** Whether a point (measured from the area's corner, in an area `width` x `height`) is in a strip that is kept clear. */
export function inKeepClear(x: number, y: number, width: number, height: number, keep: KeepClear): boolean {
  return x < keep.left - 1e-9 || x > width - keep.right + 1e-9 || y < keep.top - 1e-9 || y > height - keep.bottom + 1e-9;
}

/**
 * The points outside the kept-clear strips. `offset` is where the points' own (0, 0) sits in the area. For motifs (`groups` given) a copy that has
 * a stone in a strip is left out whole, so no half hearts are left along a seam.
 */
export function filterKeepClear(points: Point[], groups: number[] | undefined, offset: number, width: number, height: number, keep: KeepClear): { points: Point[]; groups: number[] | undefined } {
  const bad = points.map((p) => inKeepClear(p.x + offset, p.y + offset, width, height, keep));
  const badGroups = new Set<number>();
  if (groups) bad.forEach((b, i) => { if (b) badGroups.add(groups[i]!); });
  const keepIt = points.map((_, i) => (groups ? !badGroups.has(groups[i]!) : !bad[i]));
  return {
    points: points.filter((_, i) => keepIt[i]),
    groups: groups ? groups.filter((_, i) => keepIt[i]) : undefined,
  };
}
