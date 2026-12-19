/** Shared artwork preparation and validation for the editor and comparison view. */
import { buildArtworkLayers, type ArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { buildRasterLayers, type RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import { getMinimumEdgeSpacingMm } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { createOutlineTextOutlinesAsync } from '@/src/lib/rhinestone-engine/textOutline/outlineTextTemplate';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { planSizes, type SizeJob } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { generateAndResolveTemplate } from './generateAndResolveTemplate';

export type SizeSource = { widthMm: number } & (
  { type: 'svg'; svg: string } | { type: 'raster'; image: RasterImage; colours?: number; detail?: number; threshold?: number; invert?: boolean; heightMm?: number } | { type: 'text'; text: string; fontId: string }
);

// Inspect the source before smoothing can delete pinholes or isolated accents.
// Report potential noise as a review location, never as a required stone.
function rasterReview(image: RasterImage, widthMm: number) {
  const { widthPx: w, heightPx: h, rgba } = image;
  const isolated: string[] = [];
  const differs = (i: number, j: number) => (rgba[i + 3]! >= 128) !== (rgba[j + 3]! >= 128) ||
    (rgba[i + 3]! >= 128 && Math.max(Math.abs(rgba[i]! - rgba[j]!), Math.abs(rgba[i + 1]! - rgba[j + 1]!), Math.abs(rgba[i + 2]! - rgba[j + 2]!)) > 60);
  for (let y = 1; y < h - 1; y++)for (let x = 1; x < w - 1; x++) {
    const k = (y * w + x) * 4;
    if (differs(k, k - 4) && differs(k, k + 4) && differs(k, k - 4 * w) && differs(k, k + 4 * w)) {
      isolated.push(((x + .5) * widthMm / w).toFixed(2) + ', ' + ((y + .5) * widthMm / w).toFixed(2));
      if (isolated.length === 8) return isolated;
    }
  }
  return isolated;
}

// Use a continuous box filter in the pilot. With the integer downsampler
// a 1201 px source would suddenly be analysed at only 600 px.
export function sampleRaster(image: RasterImage): RasterImage {
  const { widthPx: w, heightPx: h, rgba: src } = image;
  const factor = Math.max(w, h) / 1200;
  if (factor <= 1) return image;
  const widthPx = Math.max(1, Math.round(w / factor)), heightPx = Math.max(1, Math.round(h / factor));
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  const dx = w / widthPx, dy = h / heightPx;
  for (let y = 0; y < heightPx; y++)for (let x = 0; x < widthPx; x++) {
    let a = 0, r = 0, g = 0, b = 0;
    const right = Math.min(w, (x + 1) * dx), bottom = Math.min(h, (y + 1) * dy);
    for (let j = Math.floor(y * dy); j < bottom; j++)for (let i = Math.floor(x * dx); i < right; i++) {
      const k = 4 * (j * w + i);
      const weight = (Math.min(right, i + 1) - Math.max(x * dx, i)) * (Math.min(bottom, j + 1) - Math.max(y * dy, j)) * src[k + 3]!;
      a += weight; r += weight * src[k]!; g += weight * src[k + 1]!; b += weight * src[k + 2]!;
    }
    const k = 4 * (y * widthPx + x);
    rgba[k + 3] = a / (dx * dy);
    if (a) { rgba[k] = r / a; rgba[k + 1] = g / a; rgba[k + 2] = b / a; }
  }
  return { widthPx, heightPx, rgba };
}

export async function sizeLayers(source: SizeSource, guided = false, recoverSilhouette = false, interpretAlpha = false, recoverInvertedAlpha = false): Promise<ArtworkLayers> {
  const { widthMm } = source;
  if (!Number.isFinite(widthMm) || widthMm <= 0) throw new Error('Invalid target width.');
  if (source.type === 'raster') {
    const image = source.image;
    if (!Number.isInteger(image.widthPx) || !Number.isInteger(image.heightPx) || image.widthPx <= 0 || image.heightPx <= 0 ||
      image.rgba.length !== 4 * image.widthPx * image.heightPx) throw new Error('Invalid RGBA dimensions.');
    const review = rasterReview(image, widthMm);
    const layers = buildRasterLayers(sampleRaster(image), { recoverSilhouette, interpretAlpha, recoverInvertedAlpha, widthMm, heightMm: source.heightMm ?? widthMm * image.heightPx / image.widthPx, detail: source.detail, threshold: source.threshold, invert: source.invert, preserveAspectRatio: false, colorCount: source.colours ?? 1 });
    if (review.length) layers.warnings.push('Check isolated pixels (first locations in mm from image origin) ' + review.join(' / '));
    layers.warnings.push('Check fine details after raster sampling before cutting.');
    return layers;
  }
  if (source.type === 'svg') {
    const parsed = importSvgArtwork(source.svg);
    const layers = buildArtworkLayers(parsed.shapes, { widthMm, robustScan: true, implicitFill: guided });
    layers.warnings.push(...parsed.warnings);
    return layers;
  }
  const loops = await createOutlineTextOutlinesAsync({
    id: 'trial', name: 'trial', fontId: source.fontId, text: source.text,
    stoneSize: 'SS10', targetWidthMm: widthMm, fontSizeMm: 45, coverageMode: 'outline-fill'
  });
  if (!loops.length) throw new Error('Missing outlines or unsupported characters.');
  return buildArtworkLayers([{
    order: 0, element: 'path', polylines: loops.map(points => ({ points, closed: true })),
    fill: '#000000', fillOpacity: 1, stroke: null, strokeWidth: 0, strokeOpacity: 1, opacity: 1, fillRule: 'nonzero'
  }], { widthMm, robustScan: true });
}

export async function compareSizes(job: SizeJob) {
  const plan = planSizes(job);
  type Pick = NonNullable<typeof plan.auto>;
  const checked = new Map<string, Pick>();
  async function check(choice: Pick | undefined, mustMix: boolean) {
    if (!choice) return;
    if (checked.has(choice.signature)) return checked.get(choice.signature);
    const resolved = await generateAndResolveTemplate({
      sourceTool: 'svg', generateTemplate: () => choice.template,
      requireBothSizes: mustMix, minGapMm: getMinimumEdgeSpacingMm(job.profile)
    });
    if (!resolved.template || !resolved.validation?.valid || resolved.spacingAdjustment?.adjustedStoneCount ||
      resolved.sizes?.final.edge !== choice.counts.small || resolved.sizes.final.main !== choice.counts.large)
      throw new Error('Final size or geometry check failed.');
    const final = { ...choice, template: resolved.template };
    checked.set(choice.signature, final);
    return final;
  }
  const { small, large, core, detail, local } = plan.alternatives;
  // The G adapter validates each proposal in isolation. A rejected mix
  // never fulfils an explicit pair request and cannot hide valid singles.
  async function validate(candidate: Pick | undefined, mix: boolean) {
    try { return await check(candidate,mix); }
    catch (error) {
      if (!job.guided || !(error instanceof Error) ||
        !/^(Final spacing would change|Final size or geometry|Both requested stone sizes)/.test(error.message)) throw error;
      plan.warnings.push(error.message);
      return undefined;
    }
  }
  const required = await validate(plan.required,true);
  const candidates = {
    local: await validate(local,true), small: await validate(small,false), large: await validate(large,false),
    core: await validate(core,true), detail: await validate(detail,true)
  };
  const proposals: Record<string,Pick> = {};
  for (const {key} of plan.ranking) {
    const valid = await validate(plan.proposals[key],false);
    if (valid) proposals[key] = valid;
  }
  const ranking = plan.ranking.filter(r=>proposals[r.key]);
  const winner = ranking.length ? proposals[ranking[0]!.key] : await validate(plan.auto,false);
  const auto = job.guided ? winner ?? required ?? candidates.small ?? candidates.large ?? candidates.core ?? candidates.detail ?? candidates.local : winner;
  return { ...plan, auto, required, ranking, proposals, alternatives:candidates };
}
