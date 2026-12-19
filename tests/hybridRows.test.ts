import { expect, it } from 'vitest';
import { combineRows } from '@/src/lib/rhinestone-engine/artwork/hybridRows';
import { sizeLayers } from '@/app/editor/sizeComparison';
import type { Stone } from '@/src/lib/rhinestone-engine/types';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

const recipe:Recipe={name:'Trial',source:'test',width:100,profile:'magic-flock-cricut-maker',design:'balanced',pair:['SS6','SS10'],mode:'large'};
const svg='<svg viewBox="0 0 100 80"><path fill-rule="evenodd" d="M0 0H100V80H0Z M4 4H96V76H4Z M28 28H32V36H28Z M68 28H72V36H68Z M44 46H56L50 56Z"/></svg>';
const artwork=()=>sizeLayers({type:'svg',svg,widthMm:100},true);
function dot(x:number,y:number,size:'SS6'|'SS10'='SS10'):Stone {
  return { id:x+'-'+y,center:{x,y},stoneSize:size,holeDiameterMm:spec(size,recipe.profile).holeDiameterMm,
    metadata:{layerColour:'#000000',stoneColour:'#000000'} };
}
const frame=Array.from({length:24},(_,i)=>dot(12+i*4.1,12));
const eyes=[dot(40,42),dot(80,42)], nose=[dot(60,59)];
const face=[...frame,...eyes,...nose];
const triangle=[dot(57.7,57.8),dot(62.3,57.8),dot(60,61.9)];
const paired=[dot(40,40),dot(40,44.1),dot(80,40),dot(80,44.1)];

it('borrows a triangle and paired bars from different methods, keeping the outer row and input intact',async()=>{
  const a=await artwork(), before=JSON.stringify(face);
  const candidates={curves:face,area:[...frame,...eyes,...triangle],focus:[...frame,...paired,...nose]};
  const result=combineRows(a,recipe,candidates)!;
  expect(result.stones.map(s=>s.center)).toEqual(expect.arrayContaining([...frame,...paired,...triangle].map(s=>s.center)));
  expect(result.stones).toHaveLength(frame.length+7);
  expect(new Set(result.stones.map(s=>s.metadata?.hybridSource))).toEqual(new Set(['curves','area','focus']));
  expect(JSON.stringify(face)).toBe(before);
  expect(combineRows(a,recipe,candidates)).toEqual(result);
  expect(minimumHoleGap(result.stones)).toBeGreaterThanOrEqual(.508);
});

it('refuses partial pairs, wrong stock, off-layer stones, locked changes and collisions',async()=>{
  const a=await artwork();
  for(const proposed of [[...paired.slice(0,2),eyes[1]!,...nose],
    [...eyes,...triangle.map(s=>dot(s.center.x,s.center.y,'SS6'))],
    [...eyes,...triangle.map(s=>({...s,metadata:{layerColour:'#ff0000'}}))],
    [...eyes,...triangle,dot(60,60)]]){
    expect(combineRows(a,recipe,{curves:face,area:[...frame,...proposed]})!.stones.map(s=>s.center)).toEqual(face.map(s=>s.center));
  }
  const locked=face.map(s=>({...s,metadata:{...s.metadata,locked:true}}));
  expect(combineRows(a,recipe,{curves:locked,focus:[...frame,...paired,...triangle]})!.stones).toEqual(locked);
  expect(combineRows(a,{...recipe,mode:'both'},{curves:face})).toBeUndefined();
});

it('can choose a better outer row without losing either requested size',async()=>{
  const a=await artwork();
  const mixed=[...eyes,dot(60,59,'SS6')];
  const result=combineRows(a,{...recipe,mode:'both'},{curves:[...frame.slice(0,6),...mixed],area:[...frame,...mixed]})!;
  expect(result.stones).toHaveLength(frame.length+3);
  expect(result.shape).toBe('area');
  expect(new Set(result.stones.map(s=>s.stoneSize)).size).toBe(2);
});

it('checks clearance across the new seam even when both source rows are valid',async()=>{
  const svg='<svg viewBox="0 0 100 80"><path d="M0 0H100V4H0Z M45 4.5H55V13H45Z"/></svg>';
  const close=await sizeLayers({type:'svg',svg,widthMm:100},true);
  const base=[...frame,dot(60,22)];
  const other=[...frame.map(s=>dot(s.center.x,10.4)),dot(58,15.2),dot(62.1,15.2),dot(60,19.5)];
  expect(minimumHoleGap(other)).toBeGreaterThanOrEqual(.508);
  const mix=combineRows(close,recipe,{curves:base,area:other})!;
  expect(mix.changes).toBe(0);
  expect(minimumHoleGap(mix.stones)).toBeGreaterThanOrEqual(.508);
  const rare=[...frame,...eyes,dot(60,59,'SS6')];
  expect(combineRows(await artwork(),{...recipe,mode:'both'},{curves:rare,area:[...frame,...eyes,...triangle]})!.stones
    .some(s=>s.stoneSize==='SS6')).toBe(true);
});

it('preserves actual uploaded SVG details through the editor, comparison and SVG export', async()=>{
  const {generateArtwork}=await import('@/app/editor/auto/defaultArtwork');
  const {compute}=await import('@/app/editor/auto/compute');
  const {DEFAULT_EDITOR_STATE}=await import('@/app/editor/EditorState');
  const {createBasicSvgExport}=await import('@/src/lib/rhinestone-engine');
  const tool={...DEFAULT_EDITOR_STATE.svgTool,assetKind:'svg',uploadedSvgText:svg,autoRows:'hybrid',
    targetWidthMm:100,autoPolicy:'SS10',artworkPlacement:'balanced'} as const;
  const {template}=await generateArtwork(tool);
  const comparison=await compute({...recipe,source:svg,autoRows:'hybrid'});
  expect(template.stones.map(s=>s.center)).toEqual(comparison.choices.large!.stones.map(s=>s.center));
  expect(template.metadata?.hybridChanges).toBeGreaterThan(0);
  expect(template.stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(createBasicSvgExport(template).match(/<circle\b/g)).toHaveLength(template.stones.length);
  const ring=template.stones.find(s=>s.center.x<16)!;
  expect(comparison.choices.large!.candidateHoles.some(h=>h.part===ring.metadata?.partId)).toBe(true);
},30000);

it('combines three methods on the raster cat while retaining its contour and requested stock',async()=>{
  const {Cat}=await import('lucide-react');
  const {createElement}=await import('react');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {default:sharp}=await import('sharp');
  const {generateArtwork}=await import('@/app/editor/auto/defaultArtwork');
  const {DEFAULT_EDITOR_STATE}=await import('@/app/editor/EditorState');
  const svg=renderToStaticMarkup(createElement(Cat,{size:540,strokeWidth:.65,color:'#000000'}));
  const pixels=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const image={widthPx:540,heightPx:540,rgba:new Uint8ClampedArray(pixels)};
  const tool={...DEFAULT_EDITOR_STATE.svgTool,assetKind:'image',uploadedImageDataUrl:'data:image/png;base64,abc',
    autoRows:'hybrid',autoPolicy:'SS10',targetWidthMm:124,artworkPlacement:'balanced'} as const;
  const curves=await generateArtwork({...tool,autoRows:'curves'},image);
  const {template}=await generateArtwork(tool,image);
  const source=(m:string)=>template.stones.filter(s=>s.metadata?.hybridSource===m).map(s=>s.center);
  expect(source('curves')).toHaveLength(81);
  expect(curves.template.stones.map(s=>s.center)).toEqual(expect.arrayContaining(source('curves')));
  expect(source('area')).toHaveLength(3);
  expect(source('focus')).toHaveLength(4);
  expect(template.stones.every(s=>s.stoneSize==='SS10')).toBe(true);
  expect(minimumHoleGap(template.stones)).toBeGreaterThanOrEqual(.508);
  const mix=await generateArtwork({...tool,autoPolicy:'both',autoPair:'SS6+SS10'},image);
  expect(new Set(mix.template.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS6','SS10']));
  expect(minimumHoleGap(mix.template.stones)).toBeGreaterThanOrEqual(.508);
},30000);
