import { expect, it } from 'vitest';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { flowingRows } from '@/src/lib/rhinestone-engine/artwork/flowRows';

const large = spec('SS10');
it('follows a sustained arc through turns above the straight row threshold', () => {
  const arc = Array.from({ length: 9 }, (_, i) => ({
    x: 12 * Math.cos(i * .35), y: 12 * Math.sin(i * .35), size: large, fixed: false
  }));
  expect(flowingRows(arc).fraction).toBe(1);
  expect(flowingRows(arc.slice(0, 4).concat(arc.slice(5))).fraction).toBe(0);
  expect(flowingRows([...arc].reverse()).fraction).toBe(1);
});

const leaf = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M4 88Q9 6 96 8Q79 94 4 88Z"/></svg>';
const drop = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M50 3 C66 31 85 46 85 63 A35 34 0 0 1 15 63 C15 46 34 31 50 3Z"/></svg>';

it.each([leaf, drop])('compares full layouts without changing selected stock on %s', async svg => {
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  const { planSizes } = await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
  const { minimumHoleGap } = await import('@/src/lib/rhinestone-engine/quality/artworkQuality');
  const artwork = await sizeLayers({ type: 'svg', svg, widthMm: 100 }, true);
  const job = { artwork, small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
    balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;
  const s = planSizes({ ...job, continuous: true });
  const t = planSizes({ ...job, flowing: true });
  const mixed = t.required!.template.stones;
  expect(new Set(mixed.map(p => p.stoneSize))).toEqual(new Set(['SS6', 'SS10']));
  expect(minimumHoleGap(mixed)).toBeGreaterThanOrEqual(.508);
  const before = s.alternatives.large!.template.stones;
  const after = t.alternatives.large!.template.stones;
  expect(minimumHoleGap(after)).toBeGreaterThanOrEqual(.508);
  expect(after.every(p => p.stoneSize === 'SS10')).toBe(true);
  const rows = (stones: typeof before) => flowingRows(stones.map(p => ({ ...p.center, fixed: false, size: large })));
  expect(rows(after).fraction).toBeGreaterThanOrEqual(rows(before).fraction);
  if (svg === leaf) expect(mixed[0]!.metadata?.layout).toBe('flow-double');
  if (svg === drop) expect(after[0]!.metadata?.layout).toBe('flow-close');
}, 45000);

it('uses the same T plan for a gallery heart, comparison and project reload', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const { GALLERY_SHAPES } = await import('@/app/lib/shapeGallery');
  const source = GALLERY_SHAPES.find(s => s.id === 'heart')!.svg;
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source, autoRows: 'flowing',
    autoPolicy: 'SS10', targetWidthMm: 101.6, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source, name: 'upload', width: 101.6, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'flowing', settings: svgTool });
  expect(template.stones[0]?.metadata?.layout).toMatch(/^flow-/);
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'flowing' });
}, 45000);

it('returns S unchanged for a regular rectangular grid', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H120V70H0Z"/></svg>',
    autoPolicy: 'SS10', targetWidthMm: 76, artworkPlacement: 'balanced' } as const;
  const baseline = await generateArtwork({ ...tool, autoRows: 'continuous' });
  const result = await generateArtwork({ ...tool, autoRows: 'flowing' });
  expect(result.template.stones).toEqual(baseline.template.stones);
}, 45000);
