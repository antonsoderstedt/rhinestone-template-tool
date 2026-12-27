import { channels, learnStyle, type Raster } from './styleProfile';
import type { Picture } from './pictures';

export type FusionMode = 'weave' | 'beside' | 'palette';
export type Mix = { mode: FusionMode; weight: number };
export type Fusion = Mix & { other: Picture };
export const defaultMix: Mix = { mode: 'weave', weight: 50 };
export const fuseExample =
  'Unite both subjects in a single cohesive emblem. Keep each recognizable, use flowing outlines and clear negative space.';
export const repairPrompt =
  'Restore the faint lines and sharpen existing contours. Preserve the shapes, proportions and tiny openings of the original design. Avoid adding any new elements.';

const side = 512;
type Source = { image: Raster; initial?: { invert: boolean } };
function validate({ image: { widthPx: w, heightPx: h, rgba } }: Source) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) < 1 ||
    Math.max(w, h) > 4096 ||
    rgba.length !== w * h * 4
  )
    throw Error('Referensbilden har ogiltiga mått.');
}

// Normalize both working copies to a light ground, without changing either source.
// For two side-by-side motifs each gets its own proportional letterbox.
function tile(source: Source, left: number, width: number) {
  validate(source);
  const { widthPx: w, heightPx: h, rgba } = source.image;
  const scale = Math.min(width / w, side / h) * 0.94;
  const x0 = left + (width - w * scale) / 2,
    y0 = (side - h * scale) / 2;
  const target = new Uint8ClampedArray(side * side * 4).fill(255);
  const at = (j: number, k: number) => {
    const alpha = rgba[j + 3] / 255;
    const value = rgba[j + k];
    // Invert lightness on dark mattes without turning pink into green.
    const correction = source.initial?.invert
      ? 255 - Math.max(rgba[j], rgba[j + 1], rgba[j + 2]) - Math.min(rgba[j], rgba[j + 1], rgba[j + 2])
      : 0;
    return (value + correction) * alpha + 255 * (1 - alpha);
  };
  for (let y = Math.round(y0); y < Math.round(y0 + h * scale); y++) {
    for (let x = Math.round(x0); x < Math.round(x0 + w * scale); x++) {
      const u = Math.min(w - 1, Math.max(0, (x + 0.5 - x0) / scale - 0.5)),
        v = Math.min(h - 1, Math.max(0, (y + 0.5 - y0) / scale - 0.5));
      const ax = Math.floor(u),
        ay = Math.floor(v),
        fx = u - ax,
        fy = v - ay;
      const a = 4 * (ay * w + ax),
        b = a + (ax < w - 1 ? 4 : 0),
        c = a + (ay < h - 1 ? w * 4 : 0),
        d = c + b - a;
      const start = 4 * (x + side * y);
      for (let k = 0; k < 3; k++) {
        target[start + k] =
          (at(a, k) * (1 - fx) + at(b, k) * fx) * (1 - fy) + (at(c, k) * (1 - fx) + at(d, k) * fx) * fy;
      }
    }
  }
  return target;
}

// The installed offline SDXL bridge accepts one square guide. The model sees the
// same merged PNG as the preview. Neither original is sent separately.
export function fusePixels(first: Source, second: Source, { mode, weight }: Mix) {
  if (!['weave', 'beside', 'palette'].includes(mode) || !Number.isFinite(weight) || weight < 20 || weight > 80)
    throw Error('Välj ett sätt att kombinera bilderna och en andel mellan 20 och 80 %.');
  const t = weight / 100;
  const split = mode === 'beside' ? Math.round(side * (1 - t)) : side;
  const a = tile(first, 0, split);
  const b = tile(second, split === side ? 0 : split, split === side ? side : side - split);
  const palette = mode === 'palette' ? learnStyle([second.image]).palette.map(channels) : [];
  for (let i = 0; i < a.length; i += 4) {
    if (mode === 'beside') {
      if ((i / 4) % side < split) continue;
      for (let k = 0; k < 3; k++) a[i + k] = b[i + k];
    } else if (mode === 'palette') {
      // Retain A's silhouette and lightness boundaries. B contributes both a
      // palette and position-dependent colour changes inside the silhouette.
      const amount = (255 - Math.min(a[i], a[i + 1], a[i + 2])) / 255;
      const phase = (((i / 4) % side) + Math.floor(i / 4 / side)) / (side * 2);
      const ink = palette[Math.floor(phase * palette.length)];
      for (let k = 0; k < 3; k++) {
        const painted = ink[k] * 0.72 + b[i + k] * 0.28;
        const blend = 255 - amount * (255 - painted);
        a[i + k] = a[i + k] * (1 - t) + t * blend;
      }
    } else {
      // Only the intersection is darkened. Bright blank regions should not
      // erase the input that contains a contour in the same position.
      for (let k = 0; k < 3; k++) {
        const v = 1 - (1 - a[i + k] / 255) * (1 - t * 0.85);
        const w = 1 - (1 - b[i + k] / 255) * (0.15 + t * 0.85);
        a[i + k] = 255 * v * w;
      }
    }
  }
  return { widthPx: side, heightPx: side, rgba: a };
}
