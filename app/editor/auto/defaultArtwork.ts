import { isHeartPattern } from '@/src/lib/rhinestone-engine/artwork/heartRows';
import { assertValid, autoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { recolourLocked } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import type { RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import type { SvgToolState } from '../EditorState';
import { generateSvgArtwork, type ArtworkGeneration } from '../artworkCore';
import { sizeLayers } from '../sizeComparison';
import { autoInventory } from './inventory';
import { planArtwork, rasterOptions } from './compute';

export async function generateArtwork(tool: SvgToolState, image?: RasterImage): Promise<ArtworkGeneration> {
  const design = tool.artworkPlacement;
  if (!design || design === 'classic') return generateSvgArtwork(tool);
  const height = tool.targetHeightMm || undefined;
  const width = tool.targetWidthMm || (image && height ? height * image.widthPx / image.heightPx : 0);
  if (!(width > 0 && width <= 1000)) throw new Error('Choose a width between 0 and 1,000 mm.');
  const source = image ? tool.uploadedImageDataUrl : tool.uploadedSvgText;
  if (!source) throw new Error('Missing artwork.');
  const name = (image ? tool.imageFileName : tool.svgFileName) || 'Artwork';
  const { pair, mode } = autoInventory(tool);
  const recipe: Recipe = { name, source, visualGap: tool.visualGap, autoRows: tool.autoRows, pair, width, design, mode, profile: 'magic-flock-cricut-maker' };
  const artwork = await sizeLayers(image ? {
    type: 'raster', image, widthMm: width, ...rasterOptions(tool)
  } : { type: 'svg', svg: source, widthMm: width }, true, recipe.autoRows === 'shape' || recipe.autoRows === 'regions' || recipe.autoRows === 'continuous' || recipe.autoRows === 'flowing' || recipe.autoRows === 'density' || recipe.autoRows === 'fitted' || recipe.autoRows === 'interpret',
    recipe.autoRows === 'interpret');
  for (const layer of artwork.layers) {
    const role = tool.layerRoles?.[layer.colour];
    if (role) layer.role = role;
  }
  const plan = await planArtwork(artwork, recipe);
  const choice = mode === 'auto' ? plan.auto : mode === 'both' ? plan.required : plan.alternatives[mode];
  if (!choice && isHeartPattern(tool.autoRows)) throw Error('HEART_UNAVAILABLE');
  if (!choice && tool.autoRows === 'curves' && !plan.auto) throw Error('CURVES_UNAVAILABLE');
  if (!choice && mode !== 'auto') throw Error('SIZE_UNAVAILABLE');
  if (!choice) throw new Error(plan.warnings.find(w => w.startsWith('Ett helt färglager')) ??
    'Auto could not place the stones.');
  const selected = recolourLocked(choice.template, tool.layerStoneColours ?? {});
  assertValid(autoProject(recipe, selected.stones, mode));
  const counts = new Map<string, number>();
  for (const stone of selected.stones) {
    const colour = String(stone.metadata?.layerColour);
    counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  const metadata = { ...selected.metadata };
  if (mode === 'small' || mode === 'large') {
    metadata.stoneSize = pair[mode === 'small' ? 0 : 1];
    delete metadata.edgeStoneSize;
    delete metadata.autoPair;
  } else {
    metadata.autoPair = pair.join('+');
  }
  return {
    template: {
      ...selected, name, id: image ? 'image-preview' : 'svg-preview',
      metadata: { ...metadata, artworkPlacement: design, autoRows: tool.autoRows ?? 'area', autoPolicy: tool.autoPolicy ?? 'auto', layerCount: artwork.layers.length }
    },
    info: {
      source: artwork.placedShapes ?? [], warnings: [...new Set(plan.warnings)], feasibility: null,
      stoneSize: choice.counts.large ? pair[1] : pair[0],
      layers: artwork.layers.map(({ colour, role, reason }) => ({ colour, role, reason, stones: counts.get(colour) ?? 0 })),
    }
  };
}
