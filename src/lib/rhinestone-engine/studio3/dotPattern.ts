import { ALL_OVER_MAX_STONES } from '../allOver/allOverTemplate';
import { collisions, placements, reserve, type Dot, type Point, type Size } from './spacing';

type Raster = { widthPx: number; heightPx: number; rgba: ArrayLike<number> };
export type DotPattern = {
  widthPx: number;
  heightPx: number;
  points: Point[];
  diameter: number;
  inverted: boolean;
};
type FitOptions = Size & { gap: number; width?: number; maxHeight?: number; compact?: boolean };
type Component = Point & {
  left: number; right: number; top: number; bottom: number;
  count: number; area: number; round: boolean;
};

const maxPixels = 4096 * 4096;
const minimumCount = 8;
function checkDimensions(w: number, h: number) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      Math.max(w, h) > 8192 || w * h > maxPixels) throw new RangeError('Kontrollera bildens storlek.');
}

/** Choose the foreground from opposing luminance tails and the frame.
 * Transparent artwork can also have only one visible colour. */
function foreground({ widthPx: w, heightPx: h, rgba }: Raster) {
  checkDimensions(w, h);
  if (rgba.length !== 4 * w * h) throw new RangeError('Fel antal bildpunkter.');
  const bins = new Uint32Array(256);
  const stride = w + 2;
  const mask = new Uint8Array(stride * (h + 2));
  let visible = 0, frame = 0, frameCount = 0, sum = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = (y * w + x) * 4;
    const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2], a = rgba[j + 3];
    if (!(r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && a >= 0 && a <= 255))
      throw new RangeError('Ogiltiga bildpunkter.');
    if (a < 128) continue;
    const tone = (54 * r + 183 * g + 19 * b + 128) >> 8;
    mask[(y + 1) * stride + x + 1] = tone;
    bins[tone]++;
    visible++;
    sum += tone;
    if (!y || y === h - 1 || !x || x === w - 1) {
      frame += tone;
      frameCount++;
    }
  }
  if (visible < minimumCount * 2) return null;
  const tail = Math.min(100, Math.ceil(visible / 10000));
  let dark = 0, light = 255;
  for (let n = 0; n + bins[dark] < tail; dark++) n += bins[dark];
  for (let n = 0; n + bins[light] < tail; light--) n += bins[light];
  const transparent = visible < 0.9 * w * h && light - dark < 80;
  if (!transparent && light - dark < 100) return null;
  const inverted = transparent ? sum / visible >= 128 :
    (frameCount ? frame / frameCount : sum / visible) < (dark + light) / 2;
  let ink = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y + 1) * stride + x + 1;
    const alpha = rgba[(y * w + x) * 4 + 3];
    const strength = transparent ? alpha :
      (inverted ? mask[i] - dark : light - mask[i]) * alpha / (light - dark);
    mask[i] = alpha >= 128 && strength >= 127.5 ? Math.min(255, Math.round(strength)) : 0;
    if (mask[i]) ink++;
  }
  return ink >= minimumCount * 2 && ink < w * h * 0.8 ? { mask, stride, ink, inverted } : null;
}

// An empty one-sample border avoids wrapping from one row to another.
// Weight centroids by contrast to reduce rounding artefacts in tiny dots.
function components(mask: Uint8Array, stride: number) {
  const queue = new Uint32Array(Math.min(mask.length, 262144));
  const weights = new Uint8Array(queue.length);
  const offsets = [-stride - 1, -stride, 1 - stride, -1, 1, stride - 1, stride, stride + 1];
  const found: Component[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    let left = Infinity, top = Infinity, right = 0, bottom = 0, count = 1;
    let mass = 0, sx = 0, sy = 0, peak = 0;
    queue[0] = i;
    weights[0] = mask[i];
    mask[i] = 0;
    for (let j = 0; j < count; j++) {
      const k = queue[j], x = k % stride - 1, y = Math.floor(k / stride) - 1;
      const weight = weights[j];
      mass += weight;
      sx += (x + 0.5) * weight;
      sy += (y + 0.5) * weight;
      peak = Math.max(peak, weight);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const offset of offsets) {
        const neighbour = k + offset;
        if (mask[neighbour] < 128) continue;
        if (count >= queue.length) return null;
        weights[count] = mask[neighbour];
        mask[neighbour] = 0;
        queue[count++] = neighbour;
      }
    }
    if (count < 2) continue;
    if (found.length >= 100000) return null;
    const w = right - left + 1, h = bottom - top + 1;
    const ratio = Math.max(w, h) / Math.min(w, h), coverage = count / (w * h);
    // Thick rings and hollow letters can share a filled circle's coverage.
    const centre = (Math.floor(sy / mass) + 1) * stride + Math.floor(sx / mass) + 1;
    const filled = count < 8 || queue.subarray(0, count).includes(centre);
    const round = peak >= 190 && filled && (count === 2 && w * h === 2 ||
      ratio <= 1.55 && coverage >= (count <= 32 ? 0.5 : 0.6) && (count <= 32 || coverage < 0.94));
    found.push({ x: sx / mass, y: sy / mass, left, right, top, bottom, count, area: mass / 255, round });
  }
  return found;
}

function median(a: number[]) {
  a.sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
}

export function detectDotPattern(image: Raster): DotPattern | null {
  const field = foreground(image);
  if (!field) return null;
  const { mask, stride, inverted, ink } = field;
  const items = components(mask, stride);
  if (!items) return null;
  const candidates = items.filter(p => p.round);
  if (candidates.length < minimumCount) return null;
  const typical = median(candidates.map(p => p.area));
  const keep = (p: Component) => p.round && p.area >= typical * 0.12 && p.area <= typical * 2.3;
  const pad = Math.ceil(Math.sqrt(typical) * 0.7);
  const { widthPx, heightPx } = image;
  // Reject punctuation immediately next to rejected type. Reuse the drained
  // flood-fill buffer as an exclusion map, bounding total work on noisy art.
  let marked = 0;
  for (const p of items) {
    if (keep(p) || p.count < typical * 0.65) continue;
    const left = Math.max(0, p.left - pad), right = Math.min(widthPx, p.right + pad + 1);
    for (let y = Math.max(0, p.top - pad); y <= Math.min(heightPx - 1, p.bottom + pad); y++) {
      marked += right - left;
      if (marked > mask.length * 4) return null;
      const row = (y + 1) * stride + 1;
      mask.fill(1, row + left, row + right);
    }
  }
  const selected = candidates.filter(p => keep(p) &&
    !mask[(Math.floor(p.y) + 1) * stride + Math.floor(p.x) + 1]);
  if (selected.length < minimumCount || selected.length > ALL_OVER_MAX_STONES ||
      selected.reduce((s, p) => s + p.count, 0) < ink * 0.65) return null;
  const points = selected.map(({ x, y }) => ({ x, y })).sort((a, b) => a.y - b.y || a.x - b.x);
  return { widthPx, heightPx, inverted, points, diameter: Math.sqrt(4 * median(selected.map(p => p.area)) / Math.PI) };
}

// Find the closest pair even in a nonuniform design. The two halves need
// only be compared in a strip as wide as the closest pair found so far.
function closest(points: readonly Point[]) {
  const byX = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  function between(lo: number, hi: number): number {
    if (hi - lo < 2) return Infinity;
    const mid = (lo + hi) >> 1;
    const axis = byX[mid].x;
    let distance = Math.min(between(lo, mid), between(mid, hi));
    const strip = byX.slice(lo, hi).filter(p => Math.abs(p.x - axis) < distance).sort((a, b) => a.y - b.y);
    for (let i = 0; i < strip.length; i++) {
      const p = strip[i];
      for (let j = i + 1; j < strip.length && strip[j].y - p.y < distance; j++) {
        distance = Math.min(distance, Math.hypot(p.x - strip[j].x, p.y - strip[j].y));
      }
    }
    return distance;
  }
  return between(0, byX.length);
}

/** Resolve close pairs symmetrically without changing their identities or
 * moving any centre further than a fraction of the pitch. If convergence
 * fails the caller increases the size, never removing holes. */
function relax(dots: Dot[], width: number, height: number, pitch: number) {
  const limit = pitch * 0.65, target = pitch + 0.008;
  const reach = 2 * limit + target;
  const radius = dots[0].d / 2;
  const cells = new Map<number, number[]>();
  const stride = Math.ceil(width / reach) + 2;
  const pairs: number[] = [];
  // Include every pair that could meet under the movement bound.
  for (let i = 0; i < dots.length; i++) {
    const a = dots[i], key = Math.floor(a.x / reach) + stride * Math.floor(a.y / reach);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cell = cells.get(key + dx + dy * stride);
      if (!cell) continue;
      for (const j of cell) {
        const b = dots[j];
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < reach ** 2) pairs.push(i, j);
      }
    }
    const current = cells.get(key);
    if (current) current.push(i);
    else cells.set(key, [i]);
  }
  const initial = dots.map(({ x, y }) => ({ x, y }));
  for (let pass = 0; pass < 42; pass++) {
    let settled = true;
    for (let k = 0; k < pairs.length; k += 2) {
      const a = dots[pairs[k]], b = dots[pairs[k + 1]];
      const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 >= pitch * pitch) continue;
      if (d2 === 0) return null;
      settled = false;
      const factor = 0.5 * (target / Math.sqrt(d2) - 1);
      a.x = Math.max(radius, Math.min(width - radius, a.x + dx * factor));
      a.y = Math.max(radius, Math.min(height - radius, a.y + dy * factor));
      b.x = Math.max(radius, Math.min(width - radius, b.x - dx * factor));
      b.y = Math.max(radius, Math.min(height - radius, b.y - dy * factor));
    }
    let maxSquared = 0;
    for (let i = 0; i < dots.length; i++) {
      maxSquared = Math.max(maxSquared, (dots[i].x - initial[i].x) ** 2 + (dots[i].y - initial[i].y) ** 2);
    }
    if (maxSquared > limit * limit) return null;
    if (settled) return Math.sqrt(maxSquared);
  }
  return null;
}

export function fitDotPattern(pattern: DotPattern, options: FitOptions) {
  const { widthPx, heightPx, points, diameter } = pattern;
  const { d, ss, width, maxHeight } = options;
  checkDimensions(widthPx, heightPx);
  if (!Number.isFinite(diameter) || diameter <= 0 || points.length < 2 || points.length > ALL_OVER_MAX_STONES ||
      [width, maxHeight].some(v => v !== undefined && (!Number.isFinite(v) || v <= 0 || v > 1e6)))
    throw new RangeError('Kontrollera mönster och önskade mått.');
  const { gap } = placements({ ...options, style: 'raw' });
  const pitch = d + gap + reserve;
  let x0 = Infinity, x1 = 0, y0 = Infinity, y1 = 0;
  for (const { x, y } of points) {
    if (!(x >= 0 && x <= widthPx && y >= 0 && y <= heightPx)) throw new RangeError('Ogiltigt prickläge.');
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const nearest = closest(points);
  if (nearest < 1e-4) throw new RangeError('Två prickar ligger på samma plats.');
  const span = x1 - x0, rise = y1 - y0;
  const safeScale = pitch / nearest;
  const minWidth = Math.ceil((d + span * safeScale) * 100) / 100;
  const faithfulWidth = Math.max(minWidth, d + span * d / diameter);
  const exact = span ? (minWidth - d) / span : safeScale;
  const requested = Math.min(width === undefined || !span ? exact : (width - d) / span,
    maxHeight === undefined || !rise ? Infinity : (maxHeight - d) / rise);

  function fit(scale: number, compact: boolean) {
    const width = span * scale + d, height = rise * scale + d;
    const dots: Dot[] = points.map(p => ({
      x: (p.x - x0) * scale + d / 2, y: (p.y - y0) * scale + d / 2, ss, d,
    }));
    const maxMove = compact ? relax(dots, width, height, pitch) : 0;
    if (maxMove === null || collisions(dots, gap + reserve).length) return null;
    return { dots, width, height, minWidth, faithfulWidth, faithfulDiameter: diameter * scale,
      compact: maxMove > 0, maxMove };
  }
  if (options.compact && requested < safeScale) {
    // A nearest pair bounds useful compression and also bounds neighbour
    // counts during relaxation. Search upward if the mat is too small.
    let low = Math.max(requested, safeScale * 0.45);
    const smallest = fit(low, true);
    if (smallest) return smallest;
    let high = safeScale;
    let best = null;
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      const attempt = fit(mid, true);
      if (attempt) {
        high = mid;
        best = attempt;
      } else low = mid;
    }
    if (best) return best;
  }
  const result = fit(Math.max(exact, requested), false);
  if (!result) throw new RangeError('Mönstret ryms inte med säkert hålavstånd.');
  return result;
}
