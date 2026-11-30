import { buildArtworkLayers, buildRasterLayers, chooseArtworkSize, type AutoSize, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { decodeRasterImageDataUrl } from '../lib/rasterImageDecode';
import { getImportedArtwork } from './artworkCore';
import type { SvgToolState } from './EditorState';

/** What to change in the artwork tool when a file has been chosen: the size (and a stone when the chosen one cannot keep the detail), and why. */
export interface UploadSizing {
  updates: Pick<SvgToolState, 'targetWidthMm' | 'targetHeightMm'> & Partial<Pick<SvgToolState, 'stoneSize'>>;
  size: AutoSize;
}

function sizing(size: AutoSize | null, chosen: StoneSizeId): UploadSizing | null {
  if (!size) return null;
  return {
    size,
    updates: { targetWidthMm: size.widthMm, targetHeightMm: size.heightMm, ...(size.stoneSize !== chosen ? { stoneSize: size.stoneSize } : {}) },
  };
}

/** For an SVG: measured at 100 mm, the size and stone that look best. Null when the file has nothing to fill. */
export function sizingForSvg(svgText: string, stoneSize: StoneSizeId): UploadSizing | null {
  try {
    const layers = buildArtworkLayers(getImportedArtwork(svgText).shapes, { widthMm: 100 }).layers;
    return sizing(chooseArtworkSize(layers, { stoneSize }), stoneSize);
  } catch {
    return null;
  }
}

/** The same for a picture, with the settings the picture is read with. */
export async function sizingForImage(dataUrl: string, svgTool: SvgToolState): Promise<UploadSizing | null> {
  try {
    const image = await decodeRasterImageDataUrl(dataUrl);
    const landscape = image.widthPx >= image.heightPx;
    const layers = buildRasterLayers(image, {
      colorCount: svgTool.imageColorCount ?? 1,
      widthMm: landscape ? 100 : undefined,
      heightMm: landscape ? undefined : 100,
      preserveAspectRatio: true,
      detail: svgTool.imageDetail,
      invert: svgTool.imageInvert,
      threshold: svgTool.imageThreshold,
    }).layers;
    return sizing(chooseArtworkSize(layers, { stoneSize: svgTool.stoneSize }), svgTool.stoneSize);
  } catch {
    return null;
  }
}
