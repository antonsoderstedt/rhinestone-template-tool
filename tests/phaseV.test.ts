import { expect, it } from 'vitest';
import { fittedSpan } from '@/src/lib/rhinestone-engine/artwork/fittedRows';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { visualSpacing } from '@/src/lib/rhinestone-engine/artwork/densityRows';

it('distributes residual space, retains a short centre and skips an empty span', () => {
  const x = fittedSpan(1, 23, 5, 4);
  expect(x.length).toBe(5);
  expect(x[0]! + x[4]!).toBeCloseTo(24);
  for (let i = 1; i < x.length; i++) expect(x[i]! - x[i-1]!).toBeCloseTo(x[1]! - x[0]!);
  expect(fittedSpan(9, 10, 5, 4)).toEqual([9.5]);
  expect(fittedSpan(10, 9, 5, 4)).toEqual([]);
});

const job = { small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
  balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true, visualGapMm: 2.4 } as const;
const crown = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M5 26L28 50L50 8L72 50L95 26L83 88H17Z"/></svg>';
it('opens a crown without losing tip stones or the requested stock', async () => {
  const artwork = await sizeLayers({ type: 'svg', svg: crown, widthMm: 100 }, true, true);
  const u = planSizes({ ...job, artwork }), v = planSizes({ ...job, artwork, fitted: true });
  const a = u.alternatives.large!.template.stones, b = v.alternatives.large!.template.stones;
  const size = spec('SS10');
  const error = (stones: typeof a) => visualSpacing(stones.map(s => ({ ...s.center, fixed: false, size })), 2.4).deviation;
  expect(error(b)).toBeLessThan(error(a));
  expect(v.alternatives.small!.template.stones.length).toBeLessThan(u.alternatives.small!.template.stones.length);
  expect(v.required!.template.stones.length).toBeLessThan(u.required!.template.stones.length);
  for (const [x,y] of [[10,30],[60,10],[110,30]] as const) {
    expect(Math.min(...b.map(s => Math.hypot(s.center.x-x,s.center.y-y)))).toBeLessThan(3.2);
  }
  expect(b.every(s => s.stoneSize === 'SS10')).toBe(true);
  for (const stones of [b, v.required!.template.stones]) expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  expect(new Set(v.required!.template.stones.map(s => s.stoneSize))).toEqual(new Set(['SS6','SS10']));
}, 60000);

it('retains the V gap across reload, uses the editor plan in comparison and falls back on a small part', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: crown, autoRows: 'fitted',
    visualGap: '2.2', autoPolicy: 'SS10', targetWidthMm: 76.2, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source: crown, name: 'upload', width: 76.2, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'fitted', visualGap: '2.2', settings: svgTool });
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'fitted', visualGap: '2.2' });
  const artwork = await sizeLayers({ type: 'svg', svg: crown, widthMm: 21 }, true, true);
  const small = planSizes({ ...job, artwork, fitted: true }).alternatives.large!;
  expect(small.template.stones.length).toBeLessThan(24);
  expect(small.template.stones).toEqual(planSizes({ ...job, artwork }).alternatives.large!.template.stones);
}, 60000);
