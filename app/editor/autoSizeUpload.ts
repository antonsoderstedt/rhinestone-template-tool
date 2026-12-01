import { buildArtworkLayers, buildRasterLayers, chooseArtworkSize, recommendSetup, type ArtworkSetup, type AutoSize, type ArtworkLayers, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { decodeRasterImageDataUrl } from '../lib/rasterImageDecode';
import { getImportedArtwork } from './artworkCore';
import type { SvgToolState } from './EditorState';

/** What to change in the artwork tool when a file has been chosen: the size (and a stone when the chosen one cannot keep the detail), and why. */
export interface UploadSizing {
  updates: Pick<SvgToolState, 'targetWidthMm' | 'targetHeightMm'> & Partial<Pick<SvgToolState, 'stoneSize'>>;
  size: AutoSize;
  /** The look and stone sizes that suit the artwork at this size (ADR 0077); null when there is nothing to fill. */
  setup: ArtworkSetup | null;
}

function sizing(size: AutoSize | null, chosen: StoneSizeId, layersAt: (widthMm: number) => ArtworkLayers['layers']): UploadSizing | null {
  if (!size) return null;
  return {
    size,
    setup: recommendSetup(layersAt(size.widthMm), { stoneSize: size.stoneSize }),
    updates: { targetWidthMm: size.widthMm, targetHeightMm: size.heightMm, ...(size.stoneSize !== chosen ? { stoneSize: size.stoneSize } : {}) },
  };
}

/** For an SVG: measured at 100 mm, the size and stone that look best. Null when the file has nothing to fill. */
export function sizingForSvg(svgText: string, stoneSize: StoneSizeId): UploadSizing | null {
  try {
    const shapes = getImportedArtwork(svgText).shapes;
    const layers = buildArtworkLayers(shapes, { widthMm: 100 }).layers;
    return sizing(chooseArtworkSize(layers, { stoneSize }), stoneSize, (widthMm) => buildArtworkLayers(shapes, { widthMm }).layers);
  } catch {
    return null;
  }
}

/** The same for a picture, with the settings the picture is read with. */
export async function sizingForImage(dataUrl: string, svgTool: SvgToolState): Promise<UploadSizing | null> {
  try {
    const image = await decodeRasterImageDataUrl(dataUrl);
    const landscape = image.widthPx >= image.heightPx;
    const at = (longestMm: number) => buildRasterLayers(image, {
      colorCount: svgTool.imageColorCount ?? 1,
      widthMm: landscape ? longestMm : undefined,
      heightMm: landscape ? undefined : longestMm,
      preserveAspectRatio: true,
      detail: svgTool.imageDetail,
      invert: svgTool.imageInvert,
      threshold: svgTool.imageThreshold,
    }).layers;
    const size = chooseArtworkSize(at(100), { stoneSize: svgTool.stoneSize });
    // the size is of the longer side for a picture, the width for the setup's layers: build them at the size the longer side gets
    return sizing(size, svgTool.stoneSize, () => at(size ? Math.max(size.widthMm, size.heightMm) : 100));
  } catch {
    return null;
  }
}
