import { assertValid, autoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { recolourLocked } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import type { RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import type { SvgToolState } from '../EditorState';
import { generateSvgArtwork, type ArtworkGeneration } from '../artworkCore';
import { sizeLayers } from '../sizeComparison';
import { planArtwork } from './compute';

export async function generateArtwork(tool: SvgToolState, image?: RasterImage): Promise<ArtworkGeneration> {
  const design = tool.artworkPlacement;
  if (!design || design === 'classic') return generateSvgArtwork(tool);
  const height = tool.targetHeightMm || undefined;
  const width = tool.targetWidthMm || (image && height ? height * image.widthPx / image.heightPx : 0);
  if (!(width > 0 && width <= 1000)) throw new Error('Choose a width between 0 and 1,000 mm.');
  const source = image ? tool.uploadedImageDataUrl : tool.uploadedSvgText;
  if (!source) throw new Error('Missing artwork.');
  const name = (image ? tool.imageFileName : tool.svgFileName) || 'Artwork';
  const pair = (tool.autoPair ?? 'SS6+SS10').split('+') as Recipe['pair'];
  const recipe: Recipe = { name, source, pair, width, design, mode: 'auto', profile: 'magic-flock-cricut-maker' };
  const artwork = await sizeLayers(image ? {
    type: 'raster', image, widthMm: width, heightMm: tool.preserveAspectRatio ? undefined : height,
    colours: tool.imageColorCount, threshold: tool.imageThreshold, invert: tool.imageInvert, detail: tool.imageDetail
  } : { type: 'svg', svg: source, widthMm: width }, true);
  for (const layer of artwork.layers) {
    const role = tool.layerRoles?.[layer.colour];
    if (role) layer.role = role;
  }
  const plan = await planArtwork(artwork, recipe);
  if (!plan.auto) throw new Error(plan.warnings.find(w => w.startsWith('Ett helt färglager')) ??
    'Auto could not place the stones.');
  const selected = recolourLocked(plan.auto.template, tool.layerStoneColours ?? {});
  assertValid(autoProject(recipe, selected.stones, 'auto'));
  const counts = new Map<string, number>();
  for (const stone of selected.stones) {
    const colour = String(stone.metadata?.layerColour);
    counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  return {
    template: {
      ...selected, name, id: image ? 'image-preview' : 'svg-preview',
      metadata: { ...selected.metadata, artworkPlacement: design, autoPair: pair.join('+'), layerCount: artwork.layers.length }
    },
    info: {
      source: artwork.placedShapes ?? [], warnings: [...new Set(plan.warnings)], feasibility: null,
      stoneSize: plan.auto.counts.large ? pair[1] : pair[0],
      layers: artwork.layers.map(({ colour, role, reason }) => ({ colour, role, reason, stones: counts.get(colour) ?? 0 })),
    }
  };
}
