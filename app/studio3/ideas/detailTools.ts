import type { RasterArtworkImageData as Pixels } from '@/src/lib/rhinestone-engine/image/rasterArtworkTemplate';
import type { Artwork } from './artwork';
import type { FocusArea } from '@/src/lib/rhinestone-engine/studio3/portrait';

export function gray(p: ArrayLike<number>, i: number) {
  return Math.round(0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]);
}
// Treat white ink on transparent PNGs like dark ink on white, in either polarity.
export function composite(raw: Pixels, negative: boolean) {
  const rgba = new Uint8ClampedArray(raw.rgba.length);
  const alpha = new Uint8Array(raw.widthPx * raw.heightPx);
  for (let i = 0; i < rgba.length; i += 4) {
    alpha[i / 4] = raw.rgba[i + 3];
    const a = raw.rgba[i + 3] / 255;
    for (let c = 0; c < 3; c++) rgba[i + c] = a * raw.rgba[i + c] + (1 - a) * (negative ? 0 : 255);
    rgba[i + 3] = 255;
  }
  return { widthPx: raw.widthPx, heightPx: raw.heightPx, rgba, alpha };
}

// Opt-in reconstruction. Stretch the robust tonal range, then interpolate
// subpixels and sharpen only edges with evidence in the original samples.
export function restore(image: Artwork) {
  const { widthPx: w, heightPx: h, rgba: p } = image;
  const scale = Math.max(1, Math.min(4, Math.floor(1024 / Math.max(w, h))));
  const widthPx = w * scale,
    heightPx = h * scale;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  const alpha = image.alpha && new Uint8Array(widthPx * heightPx);
  const bins = new Uint32Array(256);
  const lum = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = gray(p, i * 4);
    bins[lum[i]]++;
  }
  const cutoff = w * h * 0.004;
  let lo = 0,
    hi = 255,
    left = 0,
    right = 0;
  while (lo < 255 && (left += bins[lo]) <= cutoff) lo++;
  while (hi > 0 && (right += bins[hi]) <= cutoff) hi--;
  const gain = hi - lo < 8 ? 1 : Math.min(4, 245 / (hi - lo)),
    mid = gain === 1 ? 127.5 : (hi + lo) / 2;
  const sharp = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      const local =
        (lum[x ? j - 1 : j] + lum[x + 1 < w ? j + 1 : j] + lum[y ? j - w : j] + lum[y + 1 < h ? j + w : j]) /
        4;
      const edge = lum[j] - local;
      sharp[j] =
        127.5 +
        (lum[j] - mid) * gain -
        lum[j] +
        Math.sign(edge) * Math.min(30, Math.max(0, Math.abs(edge) - 4) * 0.58 * gain);
    }
  for (let y = 0; y < heightPx; y++)
    for (let x = 0; x < widthPx; x++) {
      const u = Math.max(0, (x + 0.5) / scale - 0.5),
        v = Math.max(0, (y + 0.5) / scale - 0.5);
      const ix = Math.floor(u),
        iy = Math.floor(v),
        a = ix + w * iy,
        b = ix + 1 < w ? a + 1 : a,
        c = iy + 1 < h ? a + w : a,
        d = c + b - a;
      const tx = u - ix,
        ty = v - iy,
        j = 4 * (y * widthPx + x);
      for (let k = 0; k < 3; k++) {
        const top = (p[4 * a + k] + sharp[a]) * (1 - tx) + (p[4 * b + k] + sharp[b]) * tx;
        const bottom = (p[4 * c + k] + sharp[c]) * (1 - tx) + (p[4 * d + k] + sharp[d]) * tx;
        rgba[j + k] = top * (1 - ty) + bottom * ty;
      }
      if (alpha && image.alpha) {
        alpha[j / 4] = image.alpha[Math.floor(y / scale) * w + Math.floor(x / scale)];
        if (!alpha[j / 4]) {
          const src = 4 * (Math.floor(y / scale) * w + Math.floor(x / scale));
          rgba.fill(p[src], j, j + 3);
        }
      }
      rgba[j + 3] = 255;
    }
  return { widthPx, heightPx, rgba, alpha };
}

// Estimate each enclosed island by the short side of its bounding box.
// Ignore isolated pinholes and tiny JPEG artefacts.
export function openings(image: Pixels, threshold: number, invert: boolean) {
  const { widthPx: w, heightPx: h, rgba: p } = image;
  const open = new Uint8Array(w * h),
    queue = new Int32Array(w * h),
    spans: number[] = [];
  for (let i = 0; i < open.length; i++) {
    const v = gray(p, i * 4);
    open[i] = +(invert ? v < threshold : v > threshold);
  }
  for (let i = 0; i < open.length; i++) {
    if (!open[i]) continue;
    queue[0] = i;
    open[i] = 0;
    let n = 1,
      edge = false;
    for (let j = 0; j < n; j++) {
      const t = queue[j],
        x = t % w,
        y = (t - x) / w;
      if (!x || !y || x === w - 1 || y === h - 1) edge = true;
      for (let k = 0; k < 4; k++) {
        const m = k === 0 ? t - w : k === 1 ? t + w : k === 2 ? (x ? t - 1 : t) : x < w - 1 ? t + 1 : t;
        if (open[m]) {
          open[m] = 0;
          queue[n++] = m;
        }
      }
    }
    if (edge || n < Math.max(4, w * h * 0.00002)) continue;
    let left = w,
      right = 0,
      top = h,
      bottom = 0;
    for (let j = 0; j < n; j++) {
      const x = queue[j] % w,
        y = (queue[j] - x) / w;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    spans.push(Math.min(right - left + 1, bottom - top + 1) / w);
  }
  return spans.sort((a, b) => a - b);
}

// The Mac helper sees a centred, letterboxed 512px preview, never the file.
export function mapFace(value: unknown, w: number, h: number): FocusArea[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 3) return [];
  const sx = Math.max(w, h) / w,
    sy = Math.max(w, h) / h;
  const result: FocusArea[] = [];
  for (const a of value) {
    if (!a || ![a.x, a.y, a.rx, a.ry].every(Number.isFinite)) return [];
    const x = (a.x - 0.5) * sx + 0.5,
      y = (a.y - 0.5) * sy + 0.5,
      rx = a.rx * sx,
      ry = a.ry * sy;
    if (x <= 0 || x >= 1 || y <= 0 || y >= 1 || rx <= 0 || rx > 0.5 || ry <= 0 || ry > 0.5) return [];
    result.push({ x, y, rx, ry });
  }
  return result;
}

// A conservative front-view suggestion for ink illustrations. A pair of
// dark pupils should sit between light and roughly symmetric eye whites.
// A lower, wider contrasting mark can then serve as a lip suggestion.
export function featurePair({ widthPx: w, heightPx: h, rgba }: Pixels): FocusArea[] {
  if (Math.min(w, h) < 36) return [];
  const stride = w + 1,
    integral = new Uint32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let total = 0;
    for (let x = 0; x < w; x++) {
      total += gray(rgba, 4 * (y * w + x));
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + total;
    }
  }
  function mean(x: number, y: number, rx: number, ry: number) {
    const l = Math.max(0, Math.floor(x - rx)),
      r = Math.min(w, Math.ceil(x + rx)),
      t = Math.max(0, Math.floor(y - ry)) * stride,
      b = Math.min(h, Math.ceil(y + ry)) * stride;
    if (r <= l || b <= t) return 0;
    return (
      ((integral[b + r] - integral[b + l] - integral[t + r] + integral[t + l]) * stride) / ((r - l) * (b - t))
    );
  }
  let x = 0,
    y = 0,
    d = 0,
    score = 56;
  function eye(cx: number, cy: number, gap: number) {
    const pupil = mean(cx, cy, 0.035 * gap, 0.034 * gap);
    const a = mean(cx - 0.086 * gap, cy, 0.04 * gap, 0.035 * gap),
      b = mean(cx + 0.086 * gap, cy, 0.04 * gap, 0.035 * gap);
    const whites = Math.min(a, b);
    const edge = mean(cx, cy - 0.096 * gap, 0.185 * gap, 0.026 * gap);
    const above = mean(cx, cy - 0.21 * gap, 0.19 * gap, 0.065 * gap);
    const below = mean(cx, cy + 0.201 * gap, 0.19 * gap, 0.065 * gap);
    return (whites - pupil) * 0.64 + (whites - edge) * 0.32 + (above + below - 2 * edge) * 0.07;
  }
  const step = Math.max(1, Math.round(Math.min(w, h) / 180));
  for (
    let gap = Math.max(step * 12, Math.round(w * 0.15));
    gap <= Math.min(0.55 * w, 0.54 * h);
    gap += 2 * step
  )
    for (let cy = Math.round(0.2 * h); cy < 0.68 * h; cy += step)
      for (
        let cx = Math.round(Math.max(0.3 * w, gap * 0.7));
        cx < Math.min(0.7 * w, w - gap * 0.7);
        cx += step
      ) {
        const a = eye(cx - gap / 2, cy, gap),
          b = eye(cx + gap / 2, cy, gap);
        if (Math.min(a, b) < 42) continue;
        const strength =
          Math.min(a, b) * 0.68 + (a + b) * 0.16 - 70 * Math.abs(cx / w - 0.5) - 35 * Math.abs(cy / h - 0.46);
        if (strength > score) {
          score = strength;
          x = cx;
          y = cy;
          d = gap;
        }
      }
  if (!d) return [];
  const eyes = [-0.5, 0.5].map((k) => ({
    x: (x + d * k) / w,
    y: y / h,
    rx: (d * 0.35) / w,
    ry: (d * 0.215) / h,
  }));
  let mouth = 0,
    confidence = 36;
  for (let row = y + d * 0.66; row < Math.min(h - d * 0.12, y + d * 1.33); row += step) {
    const ink = mean(x, row, 0.218 * d, 0.046 * d);
    const light = Math.min(
      mean(x, row - 0.119 * d, 0.24 * d, 0.036 * d),
      mean(x, row + 0.119 * d, 0.24 * d, 0.036 * d)
    );
    if (light - ink > confidence) {
      mouth = row;
      confidence = light - ink;
    }
  }
  if (mouth) eyes.push({ x: x / w, y: mouth / h, rx: (0.39 * d) / w, ry: (0.18 * d) / h });
  return eyes;
}
