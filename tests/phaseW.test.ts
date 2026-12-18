import { expect, it } from 'vitest';
import { buildRasterLayers } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';

const job = { small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
  balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true,
  fitted: true, visualGapMm: 2.4 } as const;

it('recovers cropped alpha artwork while respecting inversion and solid backgrounds', () => {
  const rgba = new Uint8ClampedArray(100*100*4);
  for (let y=0;y<100;y++) for (let x=0;x<100;x++) {
    rgba[4*(100*y+x)+3] = (x>30 && x<70 && y>25 && y<75) || (x<10 && y<10) ? 0 : 255;
  }
  const image = { widthPx:100, heightPx:100, rgba };
  const opts = { widthMm:80, recoverSilhouette:true };
  expect(buildRasterLayers(image, opts).layers).toHaveLength(0);
  const w = buildRasterLayers(image, { ...opts, interpretAlpha:true });
  expect(w.layers).toHaveLength(1);
  expect(w.warnings.join(' ')).toContain('transparency');
  expect(buildRasterLayers(image, { ...opts, interpretAlpha:true, invert:true })).toEqual(
    buildRasterLayers(image, { ...opts, invert:true }));
  rgba.fill(255);
  expect(buildRasterLayers(image, { ...opts, interpretAlpha:true }).layers).toHaveLength(0);
});

it('treats a narrow detached stroke as a row, not a dot, and keeps the selected stock', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H72V40H0Z M85 5H86.4V16H85Z"/></svg>';
  const artwork = await sizeLayers({ type: 'svg', svg, widthMm: 86.4 }, true, true);
  const result = planSizes({ ...job, artwork, interpret:true }).alternatives.large!;
  const stones = result.template.stones;
  expect(stones.filter(s=>s.center.x>94).length).toBeGreaterThanOrEqual(2);
  expect(stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
}, 30000);

it('repairs a proposal that crosses a protected opening and preserves locks', async () => {
  const { buildRegionField } = await import('@/src/lib/rhinestone-engine/artwork/regionField');
  const { analyseParts } = await import('@/src/lib/rhinestone-engine/artwork/partMap');
  const { sizeCandidates } = await import('@/src/lib/rhinestone-engine/artwork/sizeCandidates');
  const { spec, inside } = await import('@/src/lib/rhinestone-engine/artwork/sizeQuality');
  const { interpretPart } = await import('@/src/lib/rhinestone-engine/artwork/complexParts');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H50V40H0Z M10 10V30H40V10Z"/></svg>';
  const artwork = await sizeLayers({ type: 'svg', svg, widthMm: 50 }, true, true);
  const small = spec('SS6'), pair = { small, large:spec('SS10'), gap:.508 };
  const part = analyseParts({ field:buildRegionField(artwork.layers[0]!.mask), shapes:artwork.placedShapes ?? [],
    pitch:small.pitchMm, minimum:small.minCentreDistanceMm, hole:small.holeDiameterMm })[0]!;
  const base = sizeCandidates(part,pair,[],true)[0]!;
  const hole = part.holes[0]!;
  const invalid = { ...base, dots:[...base.dots, { ...base.dots[0]!, x:hole.x, y:hole.y }], reason:'opening-or-mask' };
  const repaired = interpretPart(part,pair,[invalid],2.4)[0]!;
  expect(repaired.interpretation).toBe('opening');
  expect(repaired.dots.every(p=>inside(part,p))).toBe(true);
  expect(repaired.grade.minGap).toBeGreaterThanOrEqual(.508);
  const locked = [{ ...invalid, method:'locked' as const }];
  expect(interpretPart(part,pair,locked,2.4)).toBe(locked);
  expect(invalid.dots).toHaveLength(base.dots.length+1);
}, 30000);

it('uses the same W result in the editor and comparison and preserves the recipe', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const junction = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H40V2H21V25H19V2H0Z"/></svg>';
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: junction, autoRows: 'interpret',
    visualGap: '2.2', autoPolicy: 'both', targetWidthMm: 70, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source: junction, name: 'upload', width: 70, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'both', autoRows: 'interpret', visualGap: '2.2', settings: svgTool });
  expect(template.stones).toEqual(result.choices.required!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'interpret', visualGap: '2.2' });
  expect(template.stones.some(s => s.metadata?.interpretation === 'mixed-branch')).toBe(true);
  expect(new Set(template.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS6','SS10']));
  expect(minimumHoleGap(template.stones)).toBeGreaterThanOrEqual(.508);
}, 60000);
