import { describe, expect, it } from 'vitest';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { analyseParts } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { localRegions } from '@/src/lib/rhinestone-engine/artwork/localRegions';

const butterfly = 'M50 44C22 0 0 4 7 28Q10 45 26 52C1 65 17 106 40 83L50 71L60 83C83 106 99 65 74 52Q90 45 93 28C100 4 78 0 50 44Z';
const crown = 'M5 26L28 50L50 8L72 50L95 26L83 88H17Z';
const cat = 'M0 0L32 19Q56 11 80 19L112 0L105 49Q107 78 56 94Q5 78 7 49Z M21 41Q35 36 45 52Q29 57 21 41Z M91 41Q77 36 67 52Q83 57 91 41Z M50 64H62L56 71Z';
const svg = (d: string, angle = 0) => `<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" transform="rotate(${angle} 50 50)" d="${d}"/></svg>`;
const small = spec('SS6');
async function measure(path: string, angle = 0) {
  const artwork = await sizeLayers({ type: 'svg', svg: svg(path, angle), widthMm: 100 }, true);
  const part = analyseParts({ field: buildRegionField(artwork.layers[0]!.mask), shapes: [],
    pitch: small.pitchMm, minimum: small.minCentreDistanceMm, hole: small.holeDiameterMm })[0]!;
  return localRegions(part, small.pitchMm);
}

describe('R divides a single painted component into local regions', () => {
  it.each([0, 27])('separates four lobes from the centre at %s degrees', async angle => {
    const plan = (await measure(butterfly, angle))!;
    expect(plan.zones).toHaveLength(5);
    expect(plan.zones.some(a => plan.zones.some(b => Math.abs(Math.sin(a.angle - b.angle)) > .5))).toBe(true);
    expect(plan.seams.length).toBeGreaterThan(10);
  });
  it('distinguishes the body from three peaks and protects internal openings', async () => {
    expect((await measure(crown))?.zones).toHaveLength(4);
    const plan = (await measure(cat))!;
    expect(plan.zones).toHaveLength(3);
    expect(plan.openings).toHaveLength(3);
  });
  it('leaves a simple single-region design alone', async () => {
    expect(await measure('M0 0H120V70H0Z')).toBeUndefined();
  });
});

describe('R placement', () => {
  it.each([['butterfly', butterfly], ['crown', crown], ['cat', cat]] as const)(
    'fits mirrored rows to the %s while respecting the material and details', async (_, path) => {
      const { planSizes } = await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
      const { minimumHoleGap } = await import('@/src/lib/rhinestone-engine/quality/artworkQuality');
      const artwork = await sizeLayers({ type: 'svg', svg: svg(path), widthMm: 100 }, true);
      const job = { artwork, small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
        balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;
      const plan = planSizes({ ...job, regional: true });
      const { stones } = plan.alternatives.large!.template;
      expect(stones[0]?.metadata?.layout).toBe('regions');
      expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
      expect(new Set(plan.required!.template.stones.map(s => s.stoneSize)).size).toBe(2);
      const x = stones.reduce((sum, s) => sum + s.center.x, 0) / stones.length;
      const geometry = (await measure(path))!;
      const pitch = spec('SS10').pitchMm;
      const seamCoverage = geometry.seams.filter(p => stones.some(({ center: q }) =>
        Math.hypot(p.x - q.x, p.y - q.y) <= .75 * pitch)).length / geometry.seams.length;
      expect(seamCoverage).toBeGreaterThan(.95);
      expect(plan.required!.template.stones[0]?.metadata?.layout).toBe('regions');
      expect(minimumHoleGap(plan.required!.template.stones)).toBeGreaterThanOrEqual(.508);
      for (const { center: p } of stones) {
        expect(stones.some(({ center: q }) => Math.hypot(p.x + q.x - 2 * x, p.y - q.y) < .003)).toBe(true);
        expect(geometry.openings.every(loop => loop.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 1.25))).toBe(true);
      }
      for (const { point: p } of geometry.tips) {
        expect(stones.some(({ center: q }) => Math.hypot(p.x - q.x, p.y - q.y) < 6)).toBe(true);
      }
    }, 30000);
});

it('uses the same R plan for an uploaded SVG, comparison and project reload', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const source = svg(butterfly);
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source, autoRows: 'regions',
    autoPolicy: 'SS10', targetWidthMm: 100, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source, name: 'upload', width: 100, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'regions', settings: svgTool });
  expect(template.stones[0]?.metadata?.layout).toBe('regions');
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'regions' });
}, 30000);

it('returns Q unchanged when there is no subdivision', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: svg('M0 0H120V70H0Z'),
    autoPolicy: 'SS10', targetWidthMm: 76, artworkPlacement: 'balanced' } as const;
  const q = await generateArtwork({ ...tool, autoRows: 'shape' });
  const r = await generateArtwork({ ...tool, autoRows: 'regions' });
  expect(r.template.stones).toEqual(q.template.stones);
}, 30000);
