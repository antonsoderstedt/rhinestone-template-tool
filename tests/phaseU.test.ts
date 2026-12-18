import { expect, it } from 'vitest';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { GALLERY_SHAPES } from '@/app/lib/shapeGallery';
import { visualSpacing } from '@/src/lib/rhinestone-engine/artwork/densityRows';

const heart = GALLERY_SHAPES.find(s => s.id === 'heart')!.svg;
const job = { small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
  balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;

it('measures visible edge gaps independently from hole clearance for mixed sizes', () => {
  const small = spec('SS6'), large = spec('SS10');
  const step = (small.visible + large.visible) / 2 + 2.4;
  const row = [small, large, small].map((size, i) => ({ x: i * step, y: 0, fixed: false, size }));
  expect(visualSpacing(row, 2.4).mean).toBeCloseTo(2.4);
  expect(visualSpacing(row, 2.4).deviation).toBeCloseTo(0);
});

it('refits the same silhouette to different air targets without resizing holes', async () => {
  const artwork = await sizeLayers({ type: 'svg', svg: heart, widthMm: 101.6 }, true, true);
  const plans = [1.4, 2.4, 3].map(visualGapMm => planSizes({ ...job, artwork, visualGapMm }));
  const counts = plans.map(p => p.alternatives.large!.template.stones.length);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  for (const p of plans) {
    for (const choice of [p.alternatives.large!, p.required!]) {
      const stones = choice.template.stones;
      expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
      expect(new Set(stones.map(s => s.holeDiameterMm))).toEqual(new Set(choice === p.required ? [2.54, 3.43] : [3.43]));
    }
  }
  const stones = plans[1]!.alternatives.large!.template.stones;
  expect(stones[0]?.metadata?.layout).toMatch(/^density-/);
  const size = spec('SS10');
  expect(visualSpacing(stones.map(p => ({ ...p.center, fixed: false, size })), 2.4).mean).toBeCloseTo(2.4, 0);
}, 60000);

it('keeps the mm setting through project reload and comparison, and rejects invalid values', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: heart, autoRows: 'density',
    visualGap: '3.0', autoPolicy: 'SS10', targetWidthMm: 76.2, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source: heart, name: 'upload', width: 76.2, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'density', visualGap: '3.0', settings: svgTool });
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'density', visualGap: '3.0' });
  expect(() => parseRhinestoneProject(JSON.stringify({ ...file, generatorState: { ...file!.generatorState, visualGap: '-3' } }))).toThrow();
}, 60000);

it('leaves a small fill unchanged and protects the T stock on fallback', async () => {
  const artwork = await sizeLayers({ type: 'svg', svg: heart, widthMm: 20 }, true, true);
  const t = planSizes({ ...job, artwork, flowing: true });
  const u = planSizes({ ...job, artwork, visualGapMm: 2.4 });
  expect(u.alternatives.large!.template.stones).toEqual(t.alternatives.large!.template.stones);
});
