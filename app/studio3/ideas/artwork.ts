import type { RasterArtworkImageData } from '../../../src/lib/rhinestone-engine/image/rasterArtworkTemplate';

// Preserve cut-outs separately from the opaque working copy used for tone sampling.
export type Artwork = RasterArtworkImageData & { alpha?: Uint8Array };
const tone = (pixels: ArrayLike<number>, i: number) =>
  Math.round(pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722);

// Inspect the composited tones so transparent white artwork remains visible.
// The edge of the image votes on the initial background, never on cut geometry.
export function prepareArtwork(raw: RasterArtworkImageData) {
  const { widthPx: w, heightPx: h, rgba: pixels } = raw;
  let clear = 0,
    ink = 0,
    total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const opacity = pixels[i + 3] / 255;
    if (opacity < 0.25) clear++;
    total += opacity;
    ink += opacity * tone(pixels, i);
  }
  const transparent = clear >= 0.01 * w * h;
  const matte = transparent && ink > total * 155 ? 0 : 255;
  const rgba = new Uint8ClampedArray(pixels.length);
  const bins = new Uint32Array(256);
  let edge = 0,
    border = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const offset = (x + y * w) * 4,
        a = pixels[offset + 3] / 255;
      for (let i = offset; i < offset + 3; i++) rgba[i] = a * pixels[i] + (1 - a) * matte;
      rgba[offset + 3] = 255;
      const lum = tone(rgba, offset);
      bins[lum]++;
      if (!x || !y || x === w - 1 || y === h - 1) {
        edge += lum;
        border++;
      }
    }
  let low = 0,
    high = 255;
  while (low < 255 && !bins[low]) low++;
  while (high > 0 && !bins[high]) high--;
  // Iterative intermeans also separates pale ink and low-contrast photos.
  let split = (low + high) / 2,
    left = low,
    right = high;
  for (let iter = 0; iter < 6; iter++) {
    let sumL = 0,
      sumR = 0,
      countL = 0,
      countR = 0;
    for (let t = low; t <= high; t++) {
      if (t <= split) {
        sumL += t * bins[t];
        countL += bins[t];
      } else {
        sumR += t * bins[t];
        countR += bins[t];
      }
    }
    if (!countL || !countR) break;
    left = sumL / countL;
    right = sumR / countR;
    split = (left + right) / 2;
  }
  const invert = transparent ? matte === 0 : high - low >= 3 && edge / border < split;
  const proposed = high - low < 3 ? 165 : right - left > 200 ? (invert ? 90 : 165) : Math.round(split);
  const threshold = Math.min(254, Math.max(1, proposed));
  return {
    image: { widthPx: w, heightPx: h, rgba },
    threshold,
    invert,
    transparent,
    hasAlpha: total < w * h,
  };
}

export function trimArtwork(image: Artwork, threshold: number, invert: boolean) {
  const { widthPx: w, heightPx: h, rgba } = image;
  let l = w,
    t = h,
    r = -1,
    b = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = tone(rgba, (x + y * w) * 4);
      if (invert ? v < threshold : v > threshold) continue;
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  if (l > r) throw Error('Inga bildpunkter valda. Ändra tröskelvärdet eller invertera.');
  if (!l && !t && r === w - 1 && b === h - 1) return image;
  const widthPx = r - l + 1,
    heightPx = b - t + 1;
  const copy = new Uint8ClampedArray(widthPx * heightPx * 4);
  const alpha = image.alpha && new Uint8Array(widthPx * heightPx);
  for (let y = 0; y < heightPx; y++) {
    const from = 4 * ((t + y) * w + l);
    if (image.alpha && alpha) alpha.set(image.alpha.subarray(from / 4, from / 4 + widthPx), y * widthPx);
    for (let i = 0; i < widthPx * 4; i++) copy[y * widthPx * 4 + i] = rgba[from + i];
  }
  return { widthPx, heightPx, rgba: copy, left: l, top: t, alpha };
}
