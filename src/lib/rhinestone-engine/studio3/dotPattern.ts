import { ALL_OVER_MAX_STONES } from '../allOver/allOverTemplate';
import { collisions, placements, reserve, type Dot, type Point, type Size } from './spacing';

type Raster = { widthPx: number; heightPx: number; rgba: ArrayLike<number> };
export type DotBackground = 'auto' | 'edge' | 'inside' | 'local';
export type DotPattern = {
  widthPx: number;
  heightPx: number;
  points: Point[];
  diameter: number;
  inverted: boolean;
};
type FitOptions = Size & { gap: number; width?: number; maxHeight?: number; compact?: boolean };
/** Source observations, in image samples. A diameter here is never a cut size. */
export type DotCandidate = Point & {
  rgb: [number, number, number];
  diameter: number;
  uncertain: boolean;
};
export type DotAnalysis = {
  pattern: DotPattern | null;
  candidates: DotCandidate[];
  reason: 'empty' | 'few' | 'ambiguous' | 'limit' | null;
};
type Component = Point & {
  left: number; right: number; top: number; bottom: number;
  count: number; area: number; round: boolean;
  rgb: DotCandidate['rgb']; uncertain: boolean;
};

const maxPixels = 4096 * 4096;
const minimumCount = 8;
function checkDimensions(w: number, h: number) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      Math.max(w, h) > 8192 || w * h > maxPixels) throw new RangeError('Kontrollera bildens storlek.');
}

// Look for a uniform border on all four sides. A stripe on just one edge
// may be part of the design and must still participate in the ambiguity test.
function frameInsets({ widthPx: w, heightPx: h, rgba }: Raster, key: number) {
  function scan(vertical: boolean, end: boolean) {
    const span = vertical ? h : w,
      depth = vertical ? w : h;
    for (let i = 0; i < Math.floor(depth / 5); i++) {
      const at = end ? depth - 1 - i : i;
      let mismatch = 0;
      for (let j = 0; j < span; j++) {
        const k = 4 * (vertical ? j * w + at : at * w + j);
        const bin =
          rgba[k + 3] < 128 ? 4096 : (rgba[k] >> 4) * 256 + (rgba[k + 1] >> 4) * 16 + (rgba[k + 2] >> 4);
        if (bin !== key && ++mismatch > span * 0.03) return i;
      }
    }
    return Math.floor(depth / 5);
  }
  const left = scan(true, false),
    top = scan(false, false),
    right = scan(true, true),
    bottom = scan(false, true);
  return left && top && right && bottom ? { left, top, right: w - right, bottom: h - bottom } : undefined;
}

// A median sample lattice rejects isolated marks. Bilinear interpolation keeps
// gradual changes in fabric lighting from becoming rectangular component edges.
function localMatte(
  { widthPx: w, heightPx: h, rgba }: Raster,
  area: { left: number; top: number; right: number; bottom: number }
) {
  const step = 12,
    cols = Math.ceil(w / step) + 1,
    rows = Math.ceil(h / step) + 1;
  const field = new Float32Array(cols * rows * 3);
  const channels = [new Uint8Array(25), new Uint8Array(25), new Uint8Array(25)];
  for (let iy = 0; iy < rows; iy++)
    for (let ix = 0; ix < cols; ix++) {
      let n = 0;
      for (let dy = -8; dy <= 8; dy += 4)
        for (let dx = -8; dx <= 8; dx += 4) {
          const x = Math.max(area.left, Math.min(area.right - 1, ix * step + dx));
          const y = Math.max(area.top, Math.min(area.bottom - 1, iy * step + dy));
          const k = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) channels[c][n] = rgba[k + c];
          n++;
        }
      for (let c = 0; c < 3; c++) field[(iy * cols + ix) * 3 + c] = channels[c].sort()[12];
    }
  return (x: number, y: number, offset: number) => {
    const fx = x / step,
      fy = y / step,
      ix = Math.floor(fx),
      iy = Math.floor(fy);
    const u = fx - ix,
      v = fy - iy;
    let contrast = 0;
    const base = (iy * cols + ix) * 3;
    for (let c = 0; c < 3; c++) {
      const k = base + c,
        j = k + cols * 3;
      const reference =
        (field[k] * (1 - u) + field[k + 3] * u) * (1 - v) + (field[j] * (1 - u) + field[j + 3] * u) * v;
      contrast = Math.max(contrast, Math.abs(rgba[offset + c] - reference));
    }
    return contrast;
  };
}

/** Estimate the matte from the most frequent coarse RGB bin on the frame.
 * A thin, differently coloured border should not become the whole matte.
 * Keep the actual channel means, not the quantised colour, for contrast. */
function foreground(image:Raster, sensitivity: number, background:DotBackground) {
  const {widthPx:w,heightPx:h,rgba}=image;
  if(!['auto','edge','inside','local'].includes(background)) throw new RangeError('Välj en bakgrundsmetod.');
  checkDimensions(w, h);
  if (rgba.length !== 4 * w * h) throw new RangeError('Fel antal bildpunkter.');
  if (!(sensitivity >= 0 && sensitivity <= 100)) throw new RangeError('Kontrollera känsligheten.');
  const clear = 4096;
  const bins = new Uint32Array(clear + 1), frame = new Uint32Array(clear + 1);
  const reds = new Float64Array(clear + 1), greens = new Float64Array(clear + 1), blues = new Float64Array(clear + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = (y * w + x) * 4;
    const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2], a = rgba[j + 3];
    if (!(r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && a >= 0 && a <= 255))
      throw new RangeError('Ogiltiga bildpunkter.');
    const key = a < 128 ? clear : (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    bins[key]++;
    if (!y || y === h - 1 || !x || x === w - 1) frame[key]++;
    if (key !== clear) {
      reds[key] += r;
      greens[key] += g;
      blues[key] += b;
    }
  }
  let key = 0, most = 0;
  for (let k = 1; k <= clear; k++) {
    if (frame[k] > frame[key]) key = k;
    if (bins[k] > bins[most]) most = k;
  }
  const border = background !== 'edge' && key !== most &&
    (background !== 'auto' || bins[most] > 0.35*w*h) ? frameInsets(image,key) : undefined;
  if (border || background === 'inside' || (background === 'auto' && bins[key] < 0.03 * w * h && bins[most] > 0.35 * w * h)) key = most;
  const area = border ?? {left:0,top:0,right:w,bottom:h};
  const local = background === 'local' && key !== clear ? localMatte(image,area) : undefined;
  const transparent = key === clear;
  const r = reds[key] / bins[key], g = greens[key] / bins[key], b = blues[key] / bins[key];
  const stride = w + 2;
  const mask = new Uint8Array(stride * (h + 2));
  // One local contrast scale per component lets equally bright hues coexist.
  // Raising sensitivity lowers the noise floor without changing the shape tests.
  const threshold = Math.round(16 + 32 * ((100 - sensitivity) / 50) ** 2);
  let ink = 0, light = 0;
  for (let y = area.top; y < area.bottom; y++) for (let x = area.left; x < area.right; x++) {
    const j = (y * w + x) * 4, alpha = rgba[j + 3];
    const strength = transparent ? alpha : alpha / 255 *
      (local ? local(x,y,j) : Math.max(Math.abs(rgba[j] - r), Math.abs(rgba[j + 1] - g), Math.abs(rgba[j + 2] - b)));
    if (strength < threshold) continue;
    mask[(y + 1) * stride + x + 1] = Math.round(strength);
    light += 54 * rgba[j] + 183 * rgba[j + 1] + 19 * rgba[j + 2];
    ink++;
  }
  const inverted = light >= ink * (transparent ? 128 * 256 : 54 * r + 183 * g + 19 * b);
  return { mask, stride, ink: ink && removeFringe(mask, stride, ink), inverted, threshold };
}

// Ignore soft edges below 60% of the local peak. Look up to two samples
// along a coloured fringe, never across a blank gap. A global threshold
// relative to the strongest colour would also hide genuine fainter dots.
function removeFringe(mask: Uint8Array, stride: number, ink: number) {
  const above = new Uint8Array(stride), farAbove = new Uint8Array(stride);
  for (let row = stride; row < mask.length - stride; row += stride) {
    let left = 0, farLeft = 0;
    for (let x = 1; x < stride - 1; x++) {
      const i = row + x, weight = mask[i];
      if (weight && weight < 153 && weight < 0.6 * Math.max(
        above[x - 1], above[x], above[x + 1], left, mask[i + 1],
        mask[i + stride - 1], mask[i + stride], mask[i + stride + 1],
        left && farLeft, mask[i + 1] && mask[i + 2],
        above[x] && farAbove[x], mask[i + stride] && mask[i + 2 * stride],
      )) {
        mask[i] = 0;
        ink--;
      }
      // Preserve unfiltered neighbours until their last comparison.
      farAbove[x] = above[x];
      above[x - 1] = left;
      farLeft = left;
      left = weight;
    }
    above[stride - 2] = left;
  }
  return ink;
}

// An empty one-sample border avoids wrapping from one row to another.
// Weight centroids by contrast to reduce rounding artefacts in tiny dots.
function components(mask: Uint8Array, stride: number, threshold: number, { rgba, widthPx, heightPx }: Raster) {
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
        if (!mask[neighbour]) continue;
        if (count >= queue.length) return null;
        weights[count] = mask[neighbour];
        mask[neighbour] = 0;
        queue[count++] = neighbour;
      }
    }
    // Small colour specks around compressed edges need stronger evidence.
    if (count < 2 || (count < 5 && peak < threshold * 1.5)) continue;
    if (found.length >= 100000) return null;
    const w = right - left + 1, h = bottom - top + 1;
    const ratio = Math.max(w, h) / Math.min(w, h), coverage = count / (w * h);
    // Thick rings and hollow letters can share a filled circle's coverage.
    const centre = (Math.floor(sy / mass) + 1) * stride + Math.floor(sx / mass) + 1;
    const filled = count < 8 || queue.subarray(0, count).includes(centre);
    let round = filled && (count === 2 && w * h === 2 ||
      ratio <= 1.55 && coverage >= (count <= 32 ? 0.5 : 0.6) && (count <= 32 || coverage < 0.94));
    // A thick glyph can cross its own centroid. Check the inscribed central
    // rectangle as well, leaving a generous rim for antialiasing.
    if (round && count > 32) {
      const insetX = Math.ceil(w * 0.24), insetY = Math.ceil(h * 0.24);
      const required = (w - 2 * insetX) * (h - 2 * insetY);
      let inner = 0;
      for (let j = 0; j < count; j++) {
        const x = queue[j] % stride - 1, y = Math.floor(queue[j] / stride) - 1;
        if (x >= left + insetX && x <= right - insetX && y >= top + insetY && y <= bottom - insetY) inner++;
      }
      round = inner >= 0.9 * required;
    }
    // Sample the solid core so a soft edge does not tint the proposed colour.
    let r = 0, g = 0, b = 0, core = 0;
    if (round) for (let j = 0; j < count; j++) {
      if (weights[j] < 0.9 * peak) continue;
      const k = queue[j], offset = 4 * ((Math.floor(k / stride) - 1) * widthPx + k % stride - 1);
      r += rgba[offset];
      g += rgba[offset + 1];
      b += rgba[offset + 2];
      core++;
    }
    const rgb: DotCandidate['rgb'] = core ? [Math.round(r / core), Math.round(g / core), Math.round(b / core)] : [0, 0, 0];
    // A clean five-sample-wide disk occupies just 13/25 of its bounding box.
    const uncertain = !left || !top || right === widthPx - 1 || bottom === heightPx - 1 ||
      count < 5 || peak < 80 || ratio > 1.3 || (count > 32 && coverage < 0.65);
    found.push({ x: sx / mass, y: sy / mass, left, right, top, bottom, count, area: mass / peak, round, rgb, uncertain });
  }
  return found;
}

function median(a: number[]) {
  a.sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
}

function reject(reason: NonNullable<DotAnalysis['reason']>, candidates: DotCandidate[] = []): DotAnalysis {
  return { pattern: null, candidates, reason };
}

/** A rejected layout can still have useful evidence for manual correction.
 * For accepted layouts the candidate ordering always matches pattern.points. */
export function analyzeDotPattern(image: Raster, sensitivity = 50, background:DotBackground='auto'): DotAnalysis {
  const { mask, stride, inverted, ink, threshold } = foreground(image, sensitivity, background);
  const { widthPx, heightPx } = image;
  if (!ink) return reject('empty');
  if (ink >= widthPx * heightPx * 0.8) return reject('ambiguous');
  const items = components(mask, stride, threshold, image);
  if (!items) return reject('limit');
  const round = items.filter(p => p.round).sort((a, b) => a.area - b.area);
  if (!round.length) return reject('ambiguous');
  if (round.length > ALL_OVER_MAX_STONES) return reject('limit');
  const typical = median(round.map(p => p.area));
  // Repeated small and large dots form their own populations. The old single
  // median gate would discard an entire second size, even on a perfect grid.
  const outliers = new Set<Component>();
  for (const [i, p] of round.entries()) {
    const repeated = round[i - 1]?.area >= p.area * 0.75 || round[i + 1]?.area <= p.area / 0.75;
    if (!repeated && (p.area < typical * 0.12 || p.area > typical * 2.3)) {
      p.uncertain = true;
      outliers.add(p);
    }
  }
  const pad = Math.ceil(Math.sqrt(typical) * 0.7);
  // Reject punctuation immediately next to rejected type. Reuse the drained
  // flood-fill buffer as an exclusion map, bounding total work on noisy art.
  let marked = 0;
  for (const p of items) {
    if (p.round || p.count < typical * 0.65) continue;
    const left = Math.max(0, p.left - pad), right = Math.min(widthPx, p.right + pad + 1);
    for (let y = Math.max(0, p.top - pad); y <= Math.min(heightPx - 1, p.bottom + pad); y++) {
      marked += right - left;
      if (marked > mask.length * 4) return reject('limit');
      const row = (y + 1) * stride + 1;
      mask.fill(1, row + left, row + right);
    }
  }
  round.sort((a, b) => a.y - b.y || a.x - b.x);
  const selected = round.filter(p => !mask[(Math.floor(p.y) + 1) * stride + Math.floor(p.x) + 1]);
  // Preserve a lone accent for review but never let it justify accepting
  // an illustration containing a single large disk and incidental dots.
  const ambiguous = selected.reduce((s, p) => outliers.has(p) ? s : s + p.count, 0) < ink * 0.65;
  const reason = ambiguous ? 'ambiguous' : selected.length < minimumCount ? 'few' : null;
  const candidates = (reason ? round : selected).map(({ x, y, rgb, area, uncertain }) => ({
    x, y, rgb, diameter: Math.sqrt(4 * area / Math.PI), uncertain: uncertain || ambiguous,
  }));
  if (reason) return reject(reason, candidates);
  const points = candidates.map(({ x, y }) => ({ x, y }));
  const diameter = Math.sqrt(4 * median(selected.map(p => p.area)) / Math.PI);
  return { pattern: { widthPx, heightPx, inverted, points, diameter }, candidates, reason };
}

export function detectDotPattern(image: Raster): DotPattern | null {
  return analyzeDotPattern(image).pattern;
}

// Find the closest pair even in a nonuniform design. The two halves need
// only be compared in a strip as wide as the closest pair found so far.
export function closest(points: readonly Point[]) {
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
  // Rounding a near-zero horizontal span before scaling can turn a short
  // vertical seam into metres. Round only when formatting for display.
  const minWidth = d + span * safeScale;
  const faithfulWidth = Math.max(minWidth, d + span * d / diameter);
  const exact = safeScale;
  const requested = Math.min(width === undefined || !span ? (!span && maxHeight !== undefined ? Infinity : exact) : (width - d) / span,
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
