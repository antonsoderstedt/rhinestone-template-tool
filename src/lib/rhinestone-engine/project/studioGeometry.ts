interface Override {
  d?: number;
  profile?: string;
  approved?: boolean;
  confirmation?: string;
}

/** Measurements come from measuredHoles. Fixed imports always win, even in a calibrated project. */
export function studioHole(
  ss: string,
  defaultMm: number,
  material: string,
  measured: ReadonlyMap<string, number>,
  local?: Override,
  fixedMm?: number
) {
  const override = local?.d;
  const hasOverride = typeof override === 'number' && Number.isFinite(override) && override > 0;
  const target = hasOverride ? override : (measured.get(ss) ?? defaultMm);
  const d = fixedMm ?? target;
  const confirmed = hasOverride
    ? local?.approved === true &&
      local.profile === material &&
      local.confirmation === [material, ss, target].join('/')
    : measured.has(ss);
  return { d, ok: confirmed && Math.abs(d - target) < 1e-7 };
}

type Dot = { x: number; y: number; d: number };

/** Only pairs in the nine adjacent cells can constrain a uniform expansion. */
function neighbours(pts: readonly Dot[], cell: number, visit: (i: number, j: number, r: number) => void) {
  // Numeric cells avoid creating nine strings and arrays for every stone.
  // Columns and rows stay separate so negative coordinates cannot alias.
  const grid = new Map<number, Map<number, number[]>>();
  pts.forEach((p, i) => {
    const x = Math.floor(p.x / cell),
      y = Math.floor(p.y / cell);
    for (let dx = -1; dx <= 1; dx++) {
      const col = grid.get(x + dx);
      if (!col) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const row = col.get(y + dy);
        if (row)
          for (const j of row) {
            const q = pts[j]!;
            const a = p.x - q.x, b = p.y - q.y;
            if (Math.abs(a) > cell || Math.abs(b) > cell) continue;
            const r = Math.hypot(a, b);
            if (r <= cell) visit(i, j, r);
          }
      }
    }
    const col = grid.get(x) ?? new Map<number, number[]>();
    const entries = col.get(y);
    if (entries) entries.push(i);
    else col.set(y, [i]);
    grid.set(x, col);
  });
}

export function spacingScale(pts: readonly Dot[], gapMm: number, requestedScale = 1) {
  let factor = Math.max(0.01, requestedScale);
  neighbours(pts, (pts.reduce((a, p) => Math.max(a, p.d), 0) + gapMm) / factor, (i, j, r) => {
    factor = Math.max(factor, ((pts[i]!.d + pts[j]!.d) / 2 + gapMm) / r);
  });
  return factor;
}

/** Keep outline corners and isolated accents as long as possible. Update priorities
 * locally after every removal so adjacent gaps do not form chains. */
export function thinStones(pts: readonly Dot[], target: number) {
  const adjacent = pts.map(() => new Set<number>());
  neighbours(pts, pts.reduce((a, p) => Math.max(a, p.d), 0) * 2, (i, j, r) => {
    if (r <= pts[i]!.d + pts[j]!.d) {
      adjacent[i]!.add(j);
      adjacent[j]!.add(i);
    }
  });
  const buckets = new Map<number, Set<number>>();
  const remain = pts.map((_, i) => i);
  let max = 0;
  function insert(i: number) {
    const rank = adjacent[i]!.size;
    max = Math.max(max, rank);
    if (!buckets.has(rank)) buckets.set(rank, new Set());
    buckets.get(rank)!.add(i);
  }
  // An interleaved order avoids favouring the first row of an equally spaced field.
  for (let k = 0; k < 31; k++) for (let j = k; j < pts.length; j += 31) insert(j);
  for (let left = pts.length; left > Math.max(1, target); left--) {
    while (max > 0 && !buckets.get(max)?.size) max--;
    const choices = buckets.get(max)!;
    const i = choices.values().next().value!;
    choices.delete(i);
    remain[i] = -1;
    for (const j of adjacent[i]!) {
      buckets.get(adjacent[j]!.size)!.delete(j);
      adjacent[j]!.delete(i);
      insert(j);
    }
  }
  return remain.filter((i) => i >= 0);
}
