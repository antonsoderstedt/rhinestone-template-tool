// Shared mat planner for the preview and verified files. Geometry is in mm.
// A sheet owns complete holes, even when its bounding box overlaps another sheet.

const EPS = 1e-8;
const GAP = 0.508;
function bounds(stones) {
  if (!stones.length) return { x: 0, y: 0, w: 0, h: 0 };
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const s of stones) {
    const r = s.d / 2;
    x = Math.min(x, s.x - r);
    y = Math.min(y, s.y - r);
    right = Math.max(right, s.x + r);
    bottom = Math.max(bottom, s.y + r);
  }
  return { x, y, w: right - x, h: bottom - y };
}

// At most one cell separates any conflicting pair. Check only previously
// visited holes, regardless of their object ID, size or material colour.
function clearances(stones, cell, gap, shift) {
  let min = Infinity,
    example = null,
    issue = null,
    minBad = Infinity;
  const grid = new Map();
  let count = 0;
  for (const s of stones) {
    const x = Math.floor(s.x / cell),
      y = Math.floor(s.y / cell);
    for (let i = x - 1; i <= x + 1; i++) {
      const col = grid.get(i);
      if (!col) continue;
      for (let j = y - 1; j <= y + 1; j++) {
        const bucket = col.get(j);
        if (!bucket) continue;
        if (bucket.length > 512 && cell < 32) throw new RangeError('För många lager på samma plats.');
        for (const t of bucket) {
          const dx = s.x - t.x,
            dy = s.y - t.y;
          const d = Math.hypot(dx, dy),
            diff = d - (s.d + t.d) / 2;
          if (diff < min) {
            min = diff;
            example = [s, t];
          }
          if (diff < gap - EPS || d < (s.vis + t.vis) / 2 + (s.sheet !== t.sheet ? shift : 0) - EPS) {
            if (diff < minBad) {
              issue = [s, t];
              minBad = diff;
            }
            count++;
          }
        }
      }
    }
    if (!grid.has(x)) grid.set(x, new Map());
    const col = grid.get(x);
    if (!col.has(y)) col.set(y, []);
    col.get(y).push(s);
  }
  // An unseen pair has centre distance at least cell. Widen only for sparse fields.
  if (stones.length > 1 && min > cell - stones.reduce((d, s) => Math.max(d, s.d), 0) && cell < 1e6)
    return clearances(stones, cell * 2, gap, shift);
  return { conflicts: count, minGap: min, example: issue || example };
}

function strips(stones, axis, limit, extent, origin) {
  if (extent <= limit + EPS) return { groups: [stones], overlap: 0 };
  const points = stones.slice().sort((a, b) => a[axis] - b[axis] || b.d - a.d);
  const n = points.length;
  const low = new Float64Array(n),
    high = new Float64Array(n);
  const cuts = [0];
  let from = Infinity,
    to = -Infinity;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    low[i] = p[axis] - p.d / 2;
    high[i] = p[axis] + p.d / 2;
    // Start with the fewest possible contiguous bands in centre order.
    if (Math.max(to, high[i]) - Math.min(from, low[i]) > limit + EPS) {
      cuts.push(i);
      from = Infinity;
      to = -Infinity;
    }
    from = Math.min(from, low[i]);
    to = Math.max(to, high[i]);
  }
  cuts.push(n);
  const stride = extent / (cuts.length - 1);
  const rightLo = new Float64Array(n),
    rightHi = new Float64Array(n);
  let overlap = 0;
  // Slide each boundary back, using slack in its neighbour. Prefer clear
  // seams over even sheets. Keep each side within the mat even for mixed SS.
  for (let k = cuts.length - 2; k > 0; k--) {
    const start = cuts[k - 1],
      end = cuts[k + 1];
    let lo = Infinity,
      hi = -Infinity;
    for (let i = end - 1; i > start; i--) {
      rightLo[i] = lo = Math.min(lo, low[i]);
      rightHi[i] = hi = Math.max(hi, high[i]);
    }
    lo = Infinity;
    hi = -Infinity;
    let best = Infinity,
      score = Infinity;
    const aim = origin + k * stride;
    const oldCut = cuts[k];
    for (let i = start + 1; i <= oldCut; i++) {
      lo = Math.min(lo, low[i - 1]);
      hi = Math.max(hi, high[i - 1]);
      if (rightHi[i] - rightLo[i] > limit + EPS || hi - lo > limit + EPS) continue;
      const space = rightLo[i] - hi;
      const bleed = Math.max(0, -space);
      const rank = Math.abs((hi + rightLo[i]) / 2 - aim) - Math.min(20, space);
      if (bleed < best - EPS || (bleed <= best + EPS && rank < score)) {
        best = bleed;
        score = rank;
        cuts[k] = i;
      }
    }
    overlap += best;
  }
  const groups = [];
  for (let k = 1; k < cuts.length; k++) groups.push(points.slice(cuts[k - 1], cuts[k]));
  return { groups, overlap };
}

function partition(stones, box, mat, across, width) {
  const first = across ? strips(stones, 'x', width, box.w, box.x) : strips(stones, 'y', mat, box.h, box.y);
  const sheets = [];
  let overlap = first.overlap,
    area = 0;
  for (const band of first.groups) {
    const b = bounds(band);
    const next = across ? strips(band, 'y', mat, b.h, b.y) : strips(band, 'x', width, b.w, b.x);
    overlap += next.overlap;
    for (const points of next.groups) {
      const { x, y, w, h } = bounds(points);
      sheets.push({ x, y, w: Math.min(w, width), h: Math.min(h, mat), stones: points });
      area += w * h;
    }
  }
  return { sheets, overlap, area };
}

export const cutBounds4 = bounds;
export const cutClearance4 = (points, gap = GAP, shift = 0) =>
  clearances(points, points.reduce((d, p) => Math.max(d, p.d, p.vis || 0), 0) + gap + shift, gap, shift);
export function sheetPlan(stones, mat = 290, padding = 0, gap = GAP) {
  mat = Number(mat) === 590 ? 590 : 290;
  padding = Number(padding);
  if (!(padding >= 0 && padding < 100 && gap >= 0)) throw Error('Ogiltig marginal.');
  const width = 290 - 2 * padding;
  mat -= 2 * padding;
  if (!stones.length) return { w: 0, h: 0, conflicts: 0, materials: [], sheets: [] };
  const stock = new Map();
  let largest = 0;
  for (const { x, y, d, ss, color } of stones) {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.max(Math.abs(x), Math.abs(y)) > 1e8 ||
      !(d > 0 && d <= 290) ||
      !Number.isFinite(d)
    )
      throw new RangeError('Ogiltig stenposition eller håldiameter för mattan.');
    largest = Math.max(largest, d);
    const key = ss + '/' + String(color).toLowerCase();
    if (!stock.has(key)) stock.set(key, { ss, color, count: 0 });
    stock.get(key).count++;
  }
  const stats = clearances(stones, largest + gap, gap, 0);
  const box = bounds(stones);
  let plan = partition(stones, box, mat, false, width);
  if (box.w > width && box.h > mat) {
    const other = partition(stones, box, mat, true, width);
    // Avoid unnecessary extra transfers. For equal counts prefer free seams
    // and then less unused material.
    if (
      other.sheets.length < plan.sheets.length ||
      (other.sheets.length === plan.sheets.length &&
        (other.overlap < plan.overlap - EPS ||
          (Math.abs(other.overlap - plan.overlap) < EPS && other.area < plan.area)))
    )
      plan = other;
  }
  const sheets = plan.sheets.sort((a, b) => a.y - b.y || a.x - b.x);
  return { w: box.w, h: box.h, ...stats, materials: Array.from(stock.values()), sheets };
}
