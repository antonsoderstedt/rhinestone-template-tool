import { describe, expect, it } from 'vitest';
import { spec, type Dot } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { rowContinuity } from '@/src/lib/rhinestone-engine/artwork/continuousRows';

const large = spec('SS10'), small = spec('SS6');
const line = (n: number) => Array.from({ length: n }, (_, i) =>
  ({ x: i * large.pitchMm, y: 0, size: large, fixed: false }));

describe('S measures connected runs', () => {
  it('distinguishes a continuous row from two disjoint short rows', () => {
    expect(rowContinuity(line(8)).fraction).toBe(1);
    expect(rowContinuity(line(8).map((p, i) => ({ ...p, x: p.x + (i >= 4 ? 8 : 0) }))).fraction).toBe(0);
    expect(rowContinuity(line(5).map((p, i) => ({ ...p, y: i === 2 ? 1 : 0 }))).fraction).toBe(0);
    expect(rowContinuity(line(5).map((p, i) => ({ ...p, x: p.x + (i >= 2 ? .75 : 0) }))).fraction).toBe(0);
  });

  it('normalises a deliberate size change and follows shallow bends', () => {
    const dots: Dot[] = [];
    for (const size of [large, large, small, small, large, large]) {
      const prev = dots.at(-1);
      const x = prev ? prev.x + (prev.size.pitchMm + size.pitchMm) / 2 : 0;
      dots.push({ x, y: .006 * x * x, size, fixed: false });
    }
    expect(rowContinuity(dots).fraction).toBe(1);
    expect(rowContinuity([...dots].reverse()).fraction).toBe(1);
  });
});

const butterfly = 'M50 44C22 0 0 4 7 28Q10 45 26 52C1 65 17 106 40 83L50 71L60 83C83 106 99 65 74 52Q90 45 93 28C100 4 78 0 50 44Z';
const crown = 'M5 26L28 50L50 8L72 50L95 26L83 88H17Z';
const cat = 'M0 0L32 19Q56 11 80 19L112 0L105 49Q107 78 56 94Q5 78 7 49Z M21 41Q35 36 45 52Q29 57 21 41Z M91 41Q77 36 67 52Q83 57 91 41Z M50 64H62L56 71Z';
const svg = (d: string, angle = 0) => `<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" transform="rotate(${angle} 50 50)" d="${d}"/></svg>`;

it.each([butterfly, cat, crown])('checks R and S with real stock on %s', async path => {
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  const { planSizes } = await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
  const { minimumHoleGap } = await import('@/src/lib/rhinestone-engine/quality/artworkQuality');
  const artwork = await sizeLayers({ type: 'svg', svg: svg(path), widthMm: 100 }, true);
  const job = { artwork, small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
    balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;
  const r = planSizes({ ...job, regional: true });
  const s = planSizes({ ...job, continuous: true });
  const before = r.alternatives.large!.template.stones;
  const after = s.alternatives.large!.template.stones;
  expect(after).toHaveLength(before.length);
  expect(after.every(p => p.stoneSize === 'SS10')).toBe(true);
  for (const p of before.filter(s => s.metadata?.locked)) {
    expect(after.some(s => s.center.x === p.center.x && s.center.y === p.center.y)).toBe(true);
  }
  const x = before.reduce((sum, p) => sum + p.center.x, 0) / before.length;
  for (const p of after) expect(after.some(q =>
    Math.hypot(p.center.x + q.center.x - 2 * x, p.center.y - q.center.y) < .003)).toBe(true);
  expect(minimumHoleGap(after)).toBeGreaterThanOrEqual(.508);
  expect(minimumHoleGap(s.required!.template.stones)).toBeGreaterThanOrEqual(.508);
  expect(new Set(s.required!.template.stones.map(p => p.stoneSize)).size).toBe(2);
  expect(after[0]?.metadata?.layout).toMatch(/^continuous/);
  const rows = (stones: typeof before) => rowContinuity(stones.map(p => ({ ...p.center, fixed: false, size: large })));
  expect(rows(after).fraction).toBeGreaterThan(rows(before).fraction);
}, 30000);

it('uses the same S plan for an uploaded SVG, comparison and project reload', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const source = svg(butterfly);
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source, autoRows: 'continuous',
    autoPolicy: 'SS10', targetWidthMm: 100, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source, name: 'upload', width: 100, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'continuous', settings: svgTool });
  expect(template.stones[0]?.metadata?.layout).toMatch(/^continuous/);
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'continuous' });
}, 30000);

it('returns R unchanged for a regular rectangular grid', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: svg('M0 0H120V70H0Z'),
    autoPolicy: 'SS10', targetWidthMm: 76, artworkPlacement: 'balanced' } as const;
  const baseline = await generateArtwork({ ...tool, autoRows: 'regions' });
  const result = await generateArtwork({ ...tool, autoRows: 'continuous' });
  expect(result.template.stones).toEqual(baseline.template.stones);
}, 30000);

it('retains existing mirror matches on a partially symmetric fill', async () => {
  const { GALLERY_SHAPES } = await import('@/app/lib/shapeGallery');
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const source = GALLERY_SHAPES.find(s => s.id === 'star')!.svg.replace('#8b5cf6', '#123890');
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source,
    autoPolicy: 'SS6', targetWidthMm: 100, artworkPlacement: 'balanced' } as const;
  const r = await generateArtwork({ ...tool, autoRows: 'regions' });
  const s = await generateArtwork({ ...tool, autoRows: 'continuous' });
  const geometry = await sizeLayersForStar(source);
  const matches = (stones: typeof r.template.stones) => stones.filter(p => stones.some(q =>
    Math.hypot(p.center.x + q.center.x - 2 * geometry.x, p.center.y - q.center.y) < .06)).length;
  expect(matches(r.template.stones)).toBeGreaterThan(0);
  expect(matches(s.template.stones)).toBeGreaterThanOrEqual(matches(r.template.stones));
}, 30000);

async function sizeLayersForStar(source: string) {
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  const { buildRegionField } = await import('@/src/lib/rhinestone-engine/artwork/regionField');
  const { analyseShape } = await import('@/src/lib/rhinestone-engine/artwork/shapeAnalysis');
  const artwork = await sizeLayers({ type: 'svg', svg: source, widthMm: 100 }, true);
  return analyseShape(buildRegionField(artwork.layers[0]!.mask), small.pitchMm)!.origin;
}
