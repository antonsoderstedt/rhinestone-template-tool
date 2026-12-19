import { expect, it } from 'vitest';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';

const job = { small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
  balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true,
  fitted: true, interpret: true, visualGapMm: 2.4 } as const;

function cross(width: number) {
  const d = width / 2;
  return '<svg xmlns="http://www.w3.org/2000/svg"><path d="M49 0H51V'+(40-d)+'H100V'+
    (40+d)+'H51V80H49V'+(40+d)+'H0V'+(40-d)+'H49Z"/></svg>';
}
const parse = (svg: string) => sizeLayers({ type:'svg', svg, widthMm:100 },true,true,true);

it('emphasises the heavier crossing with one stock while preserving both arms', async () => {
  const artwork = await parse(cross(5));
  const result = planSizes({ ...job, artwork, lineWeight:true }).alternatives.large!;
  const stones = result.template.stones;
  expect(stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(stones.some(s=>s.metadata?.layout==='line-weight')).toBe(true);
  const primary = stones.filter(s=>Math.abs(s.center.y-50)<1);
  const secondary = stones.filter(s=>Math.abs(s.center.x-60)<1);
  expect(primary.length/100).toBeGreaterThan(secondary.length/80 * 1.12);
  for (const [x,y] of [[60,10],[60,90],[10,50],[110,50]] as const) {
    expect(Math.min(...stones.map(s=>Math.hypot(s.center.x-x,s.center.y-y)))).toBeLessThan(3.2);
  }
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
},30000);

it('keeps W exactly when the strokes have equal weight', async () => {
  const artwork = await parse(cross(2));
  const w = planSizes({ ...job, artwork }).alternatives.large!;
  const x = planSizes({ ...job, artwork, lineWeight:true }).alternatives.large!;
  expect(x.template.stones).toEqual(w.template.stones);
},30000);

it('persists X, reproduces the editor result and puts large stones on the heavy arm', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const junction = cross(5);
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: junction, autoRows: 'weight',
    visualGap: '2.4', autoPolicy: 'both', targetWidthMm: 100, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source: junction, name: 'upload', width: 100, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'both', autoRows: 'weight', visualGap: '2.4', settings: svgTool });
  expect(template.stones).toEqual(result.choices.required!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'weight', visualGap: '2.4' });
  expect(template.stones.some(s => s.metadata?.layout === 'line-weight')).toBe(true);
  expect(new Set(template.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS6','SS10']));
  const large = template.stones.filter(s=>s.stoneSize==='SS10');
  expect(large.every(s=>Math.abs(s.center.y-50)<1 && s.metadata?.compositionRole==='primary')).toBe(true);
  expect(minimumHoleGap(template.stones)).toBeGreaterThanOrEqual(.508);
}, 60000);

it('keeps locked locations and never emphasises a flat fill', async () => {
  const artwork = await parse(cross(5));
  const locked = planSizes({ ...job, artwork }).alternatives.large!.template.stones;
  const x = planSizes({ ...job, artwork, locks:locked, lineWeight:true }).alternatives.large!;
  expect(x.template.stones.map(s=>s.center)).toEqual(locked.map(s=>s.center));
  const solid = await parse('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H90V40H0Z"/></svg>');
  const flat = planSizes({ ...job, artwork:solid, lineWeight:true }).alternatives.large!;
  expect(flat.template.stones.some(s=>s.metadata?.layout==='line-weight')).toBe(false);
},30000);
