import { expect, it } from 'vitest';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { illustrationInk, detailPaths } from '@/src/lib/rhinestone-engine/artwork/featureDetails';
import { analyseParts } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { sizeLayers } from '@/app/editor/sizeComparison';

const job = { small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
  balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true,
  fitted: true, interpret: true, lineWeight:true, visualGapMm: 2.4 } as const;

const parse = (d: string) => sizeLayers({ type:'svg', widthMm:100,
  svg:'<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="'+d+'"/></svg>' },true,true,true);

it('recognises interior branches without labelling an open crossing', async () => {
  for (const [d, expected] of [
    ['M0 0H100V80H0Z M3 3H97V38H3Z M3 41H97V77H3Z', true],
    ['M49 0H51V39H100V41H51V80H49V41H0V39H49Z', false]
  ] as const) {
    const artwork = await parse(d);
    const part = analyseParts({field:buildRegionField(artwork.layers[0]!.mask), shapes:[], pitch:3.298,
      minimum:3.048,hole:2.54})[0]!;
    expect(detailPaths(part).size>0).toBe(expected);
    if (!expected) {
      const earlier = planSizes({ ...job, artwork }).alternatives.large!;
      const y = planSizes({ ...job, artwork, focusDetails:true }).alternatives.large!;
      expect(y.template.stones).toEqual(earlier.template.stones);
    }
  }
},30000);

it('handles small paired strokes together, respects inventory and leaves locks in place', async () => {
  const artwork = await parse('M0 0H100V80H0Z M3 3H97V77H3Z M25 30H28V36H25Z M72 30H75V36H72Z');
  const x = planSizes({ ...job, artwork }).alternatives.large!;
  const y = planSizes({ ...job, artwork, focusDetails:true }).alternatives.large!;
  const stones = y.template.stones;
  expect(stones.filter(s=>s.metadata?.feature==='pair')).toHaveLength(4);
  expect(stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  const locked = planSizes({ ...job, artwork, focusDetails:true,locks:x.template.stones }).alternatives.large!;
  expect(locked.template.stones.map(s=>s.center)).toEqual(x.template.stones.map(s=>s.center));
},30000);

function coloured() {
  const rgba = new Uint8ClampedArray(128*128*4);
  for(let y=8;y<120;y++) for(let x=8;x<120;x++) {
    const ink=x<12||x>=116||y<12||y>=116||(y>=62&&y<66);
    rgba.set(ink?[16,10,9,255]:[240,160,40,255],4*(128*y+x));
  }
  return {widthPx:128,heightPx:128,rgba};
}
it('detects sparse contour ink without changing the source or selecting solid colour', () => {
  const input = coloured();
  const copy = input.rgba.slice();
  const ink = illustrationInk(input)!;
  expect(ink.rgba[4*(128*64+50)+3]).toBe(255);
  expect(ink.rgba[4*(128*30+50)+3]).toBe(0);
  expect(input.rgba).toEqual(copy);
  expect(illustrationInk(ink)).toBeUndefined();
  input.rgba.fill(255);
  expect(illustrationInk(input)).toBeUndefined();
});

it('uses contour ink only in Y for a single non-inverted colour and retains the project mode', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { inkNotice } = await import('@/src/lib/rhinestone-engine/artwork/featureDetails');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const image = coloured();
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind:'image', uploadedImageDataUrl:'data:image/png;base64,abc',
    autoRows:'focus', autoPolicy:'SS10', targetWidthMm:108, artworkPlacement:'balanced', visualGap:'2.4' } as const;
  const y = await generateArtwork(svgTool,image);
  expect(y.info.warnings).toContain(inkNotice);
  expect(y.template.stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(minimumHoleGap(y.template.stones)).toBeGreaterThanOrEqual(.508);
  const x = await generateArtwork({...svgTool,autoRows:'weight'},image);
  expect(x.info.warnings).not.toContain(inkNotice);
  expect(y.template.stones.length).toBeLessThan(x.template.stones.length);
  const file=buildProjectFileFromEditorState({...DEFAULT_EDITOR_STATE,activeTool:'svg',svgTool});
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({autoRows:'focus',visualGap:'2.4'});
},60000);

it('emphasises the wing in a uniform-width Lucide Bird without losing the outline', async () => {
  const { Bird } = await import('lucide-react');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { default: sharp } = await import('sharp');
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const svg = renderToStaticMarkup(createElement(Bird, { size:540, strokeWidth:.65, color:'#000000' }));
  const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const image = { widthPx:540, heightPx:540, rgba:new Uint8ClampedArray(pixels) };
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind:'image', uploadedImageDataUrl:'data:image/png;base64,abc',
    autoPolicy:'SS10', targetWidthMm:124, artworkPlacement:'balanced', visualGap:'2.4' } as const;
  const x = await generateArtwork({...tool,autoRows:'weight'},image);
  const y = await generateArtwork({...tool,autoRows:'focus'},image);
  const stones = y.template.stones;
  const wing = stones.filter(s=>s.metadata?.feature==='interior');
  expect(wing.length).toBeGreaterThan(8);
  // In the 24-unit viewBox the wing passes through (13,12).
  const nearWing = (s: typeof stones[number]) =>
    Math.hypot(s.center.x-10-124*13/24,s.center.y-10-124*12/24)<8;
  expect(wing.some(nearWing)).toBe(true);
  expect(wing.filter(nearWing).length).toBeGreaterThan(x.template.stones.filter(nearWing).length);
  expect(stones.length).toBeGreaterThan(.84*x.template.stones.length);
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
},30000);
