import { describe, expect, it } from 'vitest';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { galleryShapeId, isGalleryHeart, artworkShapes } from '@/app/lib/artworkShapes';
import { GALLERY_SHAPES } from '@/app/lib/shapeGallery';
import { motifPlan } from '@/src/lib/rhinestone-engine/artwork/motifPlan';
import { uploadGuides } from '@/src/lib/rhinestone-engine/artwork/uploadGuides';
import { assertValid, autoProject, change, openProject, localChoice, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

const recipe: Recipe = { name:'Upload', source:'', width:100, profile:'magic-flock-cricut-maker', pair:['SS6','SS10'], mode:'auto' };
const stroke = (d: string, w = 5) => '<path d="'+ d +'" fill="none" stroke="#111111" stroke-width="'+w+'"/>';
const svg = (body:string) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 100">'+ body +'</svg>';
const layers = (body:string) => sizeLayers({type:'svg',svg:svg(body),widthMm:100},true);
async function plan(body:string, mode:Recipe['mode']='auto') {
  const r={...recipe,mode}, art=await layers(body);
  return motifPlan(art,r,uploadGuides(art,r));
}
const h = stroke('M5 50H105');
describe('Equivalent paths', () => {
  it.each([30,39,47,50,53,60,61,70])('same centres, stocks and counts at %i', async pos => {
    const v=stroke('M'+pos+' 10V90');
    const pairs = [[h,stroke('M5 50H'+pos)+stroke('M'+pos+' 50H105')],[h+v,v+h]];
    for (const [first,second] of pairs) {
      const a=await plan(first!), b=await plan(second!);
      for(const [left,right] of [[a.auto,b.auto],[a.alternatives.small,b.alternatives.small]]) {
        const stones=left!.template.stones;
        expect(stones).toEqual(right!.template.stones);
        assertValid(autoProject(recipe, stones,'curves'));
      }
    }
  });
  it('respects intentional gaps, weights and corners',async()=>{
    for(const line of [stroke('M56 50H105'),stroke('M55 50H105',3),stroke('M55 50V90')]){
      const art=await layers(stroke('M5 50H55')+line);
      expect(uploadGuides(art,recipe).flatMap(g=>g.lines)).toHaveLength(2);
    }
  });
  it('recognises geometry through formatting only',()=>{
    for(const shape of artworkShapes) expect(galleryShapeId(shape.svg.replace('<svg ','<svg  \n'))).toBe(shape.id);
    const heart=GALLERY_SHAPES.find(s=>s.id==='heart')!.svg;
    expect(isGalleryHeart(heart.replace(/<svg (.*?) (viewBox="[^"]+")>/,'<svg   $2  $1>\n'))).toBe(true);
    expect(isGalleryHeart(heart.replace('M50 90','M50 80'))).toBe(false);
    expect(isGalleryHeart(heart.replace('100 100','100 110'))).toBe(false);
    expect(isGalleryHeart(heart.replace('<path ','<path display="none" '))).toBe(false);
  });
});
const arm = (width:number) => '<rect x="0" y="0" width="60" height="100"/><rect x="57" y="45" width="43" height="'+width+'"/>';
describe('Masks in curve mode',()=>{
  it('covers an attached arm with a continuous row when SS6 fits',async()=>{
    for(const mode of ['small','auto'] as const){
      const p=await plan(arm(3.7),mode);
      const choice=(mode==='small'?p.alternatives.small:p.auto)!;
      const xs=choice.template.stones.map(s=>s.center.x-10).filter(x=>x>60).sort((a,b)=>a-b);
      expect(xs.at(-1)).toBeGreaterThan(95);
      expect(xs.every((x,i)=>x-(xs[i-1]??60)<5)).toBe(true);
      expect(choice.branchLoss).toBeUndefined();
      assertValid(autoProject({...recipe,mode},choice.template.stones,'curves'));
    }
  });
  it('warns at the missing branch when the selected stock cannot fit',async()=>{
    const p=await plan(arm(1.8));
    expect(p.auto!.branchLoss!.x).toBeGreaterThan(70);
    expect(p.auto!.branchLoss!.widthMm).toBeCloseTo(1.8,0);
    expect(p.warnings.length).toBeGreaterThan(0);
  });
  it('keeps the same 50 mm opening for every row proposal',async()=>{
    const p=await plan('<path fill-rule="evenodd" d="M0 50 A50 50 0 1 0 100 50 A50 50 0 1 0 0 50Z M25 50 A25 25 0 1 0 75 50 A25 25 0 1 0 25 50Z"/>');
    const holes=p.parts.flatMap(part=>part.holes.map(h=>({...h,part:part.id})));
    expect(holes).toHaveLength(1);
    expect(holes[0]!.radius).toBeCloseTo(25,0);
    for(const c of [p.auto,p.required,p.alternatives.large,p.alternatives.small]) {
      const project=autoProject(recipe,c!.template.stones,'curves',undefined,holes);
      const locked=change(project,project.stones[0]!.id,'opening');
      const other=autoProject(recipe,p.alternatives.small!.template.stones,'small',undefined,holes);
      const swapped=localChoice(locked,other,locked.stones[0]!.id);
      const restored=openProject(JSON.stringify(swapped));
      expect(restored.openings).toEqual(holes);
      assertValid(restored);
    }
  });
});

it('keeps the opening and omits the arbitrary grade focus in a continuous area',async()=>{
  const {planSizes}=await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
  const art=await layers('<path fill-rule="evenodd" d="M0 50 A50 50 0 1 0 100 50 A50 50 0 1 0 0 50Z M25 50 A25 25 0 1 0 75 50 A25 25 0 1 0 25 50Z"/>');
  const p=planSizes({artwork:art,small:'SS6',large:'SS10',profile:recipe.profile,guided:true});
  const holes=p.parts.flatMap(part=>part.holes.map(h=>({...h,part:part.id})));
  expect(holes).toHaveLength(1);
  expect(p.auto!.focus).toBeUndefined();
  const project=autoProject(recipe,p.auto!.template.stones,'area',undefined,holes);
  assertValid({...project,openings:holes});
},30000);

it('retains the uninterrupted centreline across raster and SVG at the same 100 mm scale',async()=>{
  // The SVG stroke has a 105 × 5 ink box. Account for 5 px transparent padding per side.
  const rgba=new Uint8ClampedArray(220*200*4);
  for(let x=5;x<215;x++) for(let y=95;y<105;y++) rgba[4*(y*220+x)+3]=255;
  const image={widthPx:220,heightPx:200,rgba};
  const art=await sizeLayers({type:'raster',image,widthMm:100*220/210},true);
  const vectors=(await plan(h,'small')).alternatives.small!.template.stones;
  const pixels=motifPlan(art,recipe,uploadGuides(art,recipe)).alternatives.small!.template.stones;
  function geometry(stones:typeof vectors) {
    const ordered=stones.map(s=>s.center).sort((a,b)=>a.x-b.x);
    expect(ordered.every((p,i)=>!i || Math.hypot(p.x-ordered[i-1]!.x,p.y-ordered[i-1]!.y)<4)).toBe(true);
    expect(ordered.every(p=>Math.abs(p.y-ordered[0]!.y)<.2)).toBe(true);
    return ordered.at(-1)!.x-ordered[0]!.x;
  }
  expect(Math.abs(geometry(pixels)-geometry(vectors))).toBeLessThan(3.3);
});
