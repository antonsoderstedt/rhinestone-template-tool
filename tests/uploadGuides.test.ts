import { describe, expect, it } from 'vitest';
import { artworkShapes } from '@/app/lib/artworkShapes';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { motifPlan } from '@/src/lib/rhinestone-engine/artwork/motifPlan';
import { uploadGuides } from '@/src/lib/rhinestone-engine/artwork/uploadGuides';
import { assertValid, autoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

const recipe: Recipe = { name: 'Upload', source: '', width: 100, profile: 'magic-flock-cricut-maker', pair: ['SS6','SS10'], mode: 'auto' };
async function svgLayers(svg: string) {
  return sizeLayers({ type: 'svg', svg, widthMm: recipe.width }, true);
}
const svg = (paths: string) => '<svg xmlns="http://www.w3.org/2000/svg">' + paths + '</svg>';
describe('Curves for uploaded artwork', () => {
  it.each(artworkShapes)('recovers the authored rows for a re-export of $label', async shape => {
    const layers = await svgLayers(shape.svg.replace('<svg ', '<svg id="external" ').replaceAll('#8b5cf6', '#1d2b37'));
    const expected = motifPlan(layers, recipe);
    const actual = motifPlan(layers, recipe, uploadGuides(layers, recipe));
    expect(actual.required?.template.stones).toEqual(expected.required!.template.stones);
    expect(actual.alternatives.large?.template.stones).toEqual(expected.alternatives.large!.template.stones);
  });
  it('treats a narrow stroke as detail even when it comes first, and respects ignored layers', async () => {
    const layers = await svgLayers(svg('<path fill="none" stroke="#006600" stroke-width="2" d="M25 25H75"/><path fill="none" stroke="#3366ff" stroke-width="4" d="M0 50H100"/>'));
    const plan = () => motifPlan(layers, recipe, uploadGuides(layers, recipe));
    const stones = plan().required!.template.stones;
    expect(new Set(stones.map(s => s.metadata?.layerColour + '/' + s.stoneSize))).toEqual(new Set(['#006600/SS6', '#3366ff/SS10']));
    layers.layers[0]!.role = 'ignore';
    expect(plan().auto!.template.stones.every(s => s.metadata?.layerColour === '#3366ff')).toBe(true);
  });
  it('keeps negative space in an uploaded silhouette and separates the two contours', async () => {
    const layers = await svgLayers(svg('<path fill-rule="evenodd" d="M0 0H100V100H0Z M30 30H70V70H30Z"/>'));
    const stones = motifPlan(layers, recipe, uploadGuides(layers, recipe)).required!.template.stones;
    assertValid(autoProject({ ...recipe, mode: 'both' }, stones, 'required'));
    expect(stones.every(s => Math.max(Math.abs(s.center.x - 60), Math.abs(s.center.y - 60)) > 20)).toBe(true);
    expect(stones.some(s => s.stoneSize === 'SS6' && Math.abs(s.center.x - 39) < 3)).toBe(true);
  });
  it('keeps a sustained finer tip on a continuous raster stroke', async () => {
    const n = 200, rgba = new Uint8ClampedArray(n * n * 4);
    for (let k = 0; k < n * n; k++) {
      const x = k % n, y = Math.floor(k / n);
      if (x > 12 && x < 188 && Math.abs(y - 100) <= (x < 140 ? 4 : 2)) rgba[4 * k + 3] = 255;
    }
    const layers = await sizeLayers({ type: 'raster', image: { widthPx: n, heightPx: n, rgba }, widthMm: 100 }, true);
    const stones = motifPlan(layers, recipe, uploadGuides(layers, recipe)).required!.template.stones;
    assertValid(autoProject({ ...recipe, mode: 'both' }, stones, 'required'));
    const fine = stones.filter(s => s.stoneSize === 'SS6');
    expect(fine.length).toBeGreaterThan(3);
    expect(fine.every(s => s.center.x > 76)).toBe(true);
  });

  it('finds a single curved row in a thin raster ring', async () => {
    const n = 160, rgba = new Uint8ClampedArray(n * n * 4);
    for (let k = 0; k < n * n; k++) {
      const r = Math.hypot(k % n - 79.5, Math.floor(k / n) - 79.5);
      if (Math.abs(r - 56) <= 3) rgba[k * 4 + 3] = 255;
    }
    const layers = await sizeLayers({ type: 'raster', image: { widthPx: n, heightPx: n, rgba }, widthMm: 100 }, true);
    const stones = motifPlan(layers, recipe, uploadGuides(layers, recipe)).alternatives.large!.template.stones;
    assertValid(autoProject({ ...recipe, mode: 'large' }, stones, 'large'));
    expect(stones.length).toBeGreaterThan(45);
    expect(stones.length).toBeLessThan(72);
    for (const s of stones) expect(Math.abs(Math.hypot(s.center.x - 60, s.center.y - 60) - 35)).toBeLessThan(1.3);
  });
});
