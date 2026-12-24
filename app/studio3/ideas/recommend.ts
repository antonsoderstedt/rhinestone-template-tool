import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../../../src/lib/rhinestone-engine/profiles/materialProfiles';
import type { RasterArtworkImageData } from '../../../src/lib/rhinestone-engine/image/rasterArtworkTemplate';
import { imageSheet, imageLimits } from '../../../studio2/atelierRecipes';
import type { Recipe } from './ideas';

export type Available = { label: string; width: number; height: number };

// Measure narrow strokes and internal negative spaces in both directions.
// Margins at the edge of the image are deliberately excluded.
export function assess(
  { widthPx: w, heightPx: h, rgba }: RasterArtworkImageData,
  threshold: number,
  invert: boolean,
) {
  const bins = new Uint32Array(Math.max(w, h) + 1);
  const ink = new Uint8Array(w * h);
  let inside = 0,
    count = 0;
  for (let i = 0; i < ink.length; i++) {
    const j = i * 4;
    const lum = rgba[j] * 0.2126 + rgba[j + 1] * 0.7152 + rgba[j + 2] * 0.0722;
    const light = 255 - ((255 - lum) * rgba[j + 3]) / 255;
    if (invert ? light >= threshold : light <= threshold) {
      inside++;
      ink[i] = 1;
    }
  }
  function scan(offset: number, step: number, length: number) {
    let previous = 0;
    for (let i = 1; i < length; i++) {
      const index = offset + step * i;
      if (ink[index] === ink[index - step]) continue;
      if (previous > 0) {
        bins[i - previous]++;
        count++;
      }
      previous = i;
    }
  }
  for (let i = 0; i < h; i++) scan(i * w, 1, w);
  for (let i = 0; i < w; i++) scan(i, w, h);
  let cumulative = 0,
    stroke = w;
  for (let i = 1; i < bins.length && count > 0; i++) {
    cumulative += bins[i];
    if (cumulative >= count * 0.3) {
      stroke = i;
      break;
    }
  }
  return { aspect: w / h, thinFraction: stroke / w, coverage: inside / ink.length };
}

export function recommend(info: ReturnType<typeof assess>, ss: Recipe['ss'], available?: Available) {
  const { aspect, thinFraction, coverage } = info;
  const pitch = getRecommendedHoleDiameter(ss) + getDefaultMaterialProfile().minimumEdgeSpacingMm + 0.01;
  const maxWidth = Math.floor(Math.min(imageLimits.width, imageLimits.width * aspect));
  const sheet = imageSheet(1 / aspect, { pad: 8, height: 290 }, pitch).fit;
  const fit = available ? Math.floor(Math.min(available.width, available.height * aspect, maxWidth)) : undefined;
  // Estimate the full-fill budget on a hexagonal lattice. The preview is the
  // authority on count and the final planner checks actual sheet boundaries.
  const budget = Math.floor(pitch * Math.sqrt((37000 * 0.866 * aspect) / Math.max(0.05, coverage)));
  const fine = thinFraction * sheet < pitch;
  const detailTarget = Math.ceil(pitch / Math.max(0.0001, thinFraction));
  const large = Math.min(
    maxWidth,
    budget,
    Math.round(sheet * 1.85),
    Math.max(Math.round(sheet * 1.3), detailTarget),
  );
  const suggested = Math.max(
    40,
    Math.min(fine ? Math.max(fit ?? sheet, sheet) : (fit ?? sheet), fine ? large : sheet, budget),
  );
  return { fit, sheet, large, suggested, fine, pitch, maxWidth };
}
