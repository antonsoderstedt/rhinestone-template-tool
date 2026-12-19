import { expect, it } from 'vitest';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { motifPlan } from '@/src/lib/rhinestone-engine/artwork/motifPlan';
import { uploadGuides } from '@/src/lib/rhinestone-engine/artwork/uploadGuides';
import { dist } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { repairRows } from '@/src/lib/rhinestone-engine/artwork/rowRepair';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

const recipe:Recipe = { name:'Rows', source:'', width:48, profile:'magic-flock-cricut-maker', pair:['SS6','SS10'], mode:'large' };
async function setup(path:string, width=48) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg"><path stroke="black" stroke-width="1" fill="none" d="'+path+'"/></svg>';
  const art=await sizeLayers({type:'svg',svg,widthMm:width},true);
  const guides=uploadGuides(art,recipe);
  const before=motifPlan(art,recipe,guides).alternatives.large!.template.stones;
  return {art,before,guides};
}

it.each([
  ['T','M0 0H50 M25 0V25','M0 0H18 M18 0H25 M25 0H50 M25 0V25'],
  ['X','M0 0H50 M25 -25V25','M0 0H25 M25 0H50 M25 -25V25'],
  ['Y','M0 0L25 25L50 0 M25 25V50','M0 0L25 25 M50 0L25 25 M25 25V50']
])('fits one shared %s anchor independent of SVG splits',async(_,path,split)=>{
  async function run(d:string){
    const {art,before}=await setup(d);
    const result=repairRows(art,recipe,before);
    const p={x:34,y:d.includes('M0 0H')&&!d.includes('-')?10+24/51:34};
    expect(result.stones.filter(s=>dist(s.center,p)<.01)).toHaveLength(1);
    expect(minimumHoleGap(result.stones)).toBeGreaterThanOrEqual(.508);
    return result.stones.map(s=>s.center).sort((a,b)=>a.x-b.x||a.y-b.y);
  }
  expect(await run(path!)).toEqual(await run(split!));
});

it('repairs a missing stone on a curve and retains fixed neighbours',async()=>{
  const {art,before}=await setup('M0 0 Q25 35 50 0',70);
  const removed=Math.floor(before.length/2);
  const input=before.filter((s,i)=>i!==removed).map(s=>({...s,metadata:{...s.metadata,locked:true}}));
  const result=repairRows(art,recipe,input);
  expect(result.stones).toHaveLength(before.length);
  expect(result.stones.slice(0,input.length)).toEqual(input);
  expect(result.repairs[0]?.kind).toBe('add');
  expect(result.globalGapMm).toBeGreaterThanOrEqual(.508);
  expect(result).toEqual(repairRows(art,recipe,input));
});

it('keeps an intentional gap between collinear paths',async()=>{
  const {art,before}=await setup('M0 0H21 M29 0H50',51);
  const {stones}=repairRows(art,recipe,before);
  expect(stones.every(s=>s.center.x<=31.51||s.center.x>=39.49)).toBe(true);
});

it('retains the complete closed ring',async()=>{
  const {art,before}=await setup('M0 25A25 25 0 1 1 50 25 A25 25 0 1 1 0 25 Z');
  expect(repairRows(art,recipe,before).stones).toBe(before);
});

it('balances the two sides of a gap without adding a stone if the neighbours are tight',async()=>{
  const {art,before}=await setup('M0 0H50',51);
  const input=[0,4,8,12,16,20,26.5,31,35.5,40,44.5,49].map((x,i)=>({
    ...before[i]!,center:{x:10.5+x,y:10.5}
  }));
  const r=repairRows(art,recipe,input);
  expect(r.repairs[0]?.kind).toBe('redistribute');
  expect(r.stones).toHaveLength(input.length);
  expect(r.stones[6]!.center.x-r.stones[5]!.center.x).toBeLessThan(6);
  expect(r.repairs[0]?.localGapMm).toBeGreaterThanOrEqual(.508);
  expect(r.globalGapMm).toBeCloseTo(minimumHoleGap(r.stones));
  expect(r.stones.every((s,i)=>dist(s.center,input[i]!.center)<=1.26)).toBe(true);
  const locked=input.map(s=>({...s,metadata:{...s.metadata,locked:true}}));
  expect(repairRows(art,recipe,locked).stones).toBe(locked);
});

it.each([[2,0],[5,1]])('allocates a separate tip only if the %s mm branch can take it',async(length,count)=>{
  const {art,before}=await setup('M0 0H50 M25 0V'+length);
  const result=repairRows(art,recipe,before);
  expect(result.stones.filter(s=>s.center.y>12)).toHaveLength(count);
  expect(result.globalGapMm).toBeGreaterThanOrEqual(.508);
});

it('preserves the narrower end and its stock on a taper',async()=>{
  const n=200,rgba=new Uint8ClampedArray(n*n*4);
  for(let k=0;k<n*n;k++){
    const x=k%n,y=Math.floor(k/n);
    if(x>12&&x<188&&Math.abs(y-100)<=Math.max(2,Math.min(4,17-.1*x)))rgba[4*k+3]=255;
  }
  const art=await sizeLayers({type:'raster',image:{widthPx:n,heightPx:n,rgba},widthMm:100},true);
  const mixed:Recipe={...recipe,mode:'both'};
  const input=motifPlan(art,mixed,uploadGuides(art,mixed)).required!.template.stones;
  expect(new Set(input.map(s=>s.stoneSize)).size).toBe(2);
  expect(repairRows(art,mixed,input).stones).toBe(input);
});

it('leaves the adjacent arm of a hairpin unchanged while restoring a missing centre',async()=>{
  const {art,before}=await setup('M0 0H50 V6H0',51);
  const input=before.filter((s,i)=>i!==6);
  const r=repairRows(art,recipe,input);
  expect(r.stones).toHaveLength(before.length);
  expect(r.stones.filter(s=>s.center.y>12)).toEqual(input.filter(s=>s.center.y>12));
  expect(r.stones.at(-1)!.center.y).toBeCloseTo(10.5);
  expect(r.globalGapMm).toBeGreaterThanOrEqual(.508);
});

it('opens room locally only when both sides can move without harming the next interval',async()=>{
  const {art,before}=await setup('M0 0H50',51);
  const input=[0,4.4,8.8,13.2,17.6,22,29,33.4,37.8,42.2,46.6].map((x,i)=>({
    ...before[i]!,center:{x:10.5+x,y:10.5}
  }));
  const r=repairRows(art,recipe,input);
  expect(r.repairs[0]?.kind).toBe('combine');
  expect(r.stones.length).toBe(input.length+1);
  expect(r.stones[0]).toBe(input[0]);
  expect(r.globalGapMm).toBeGreaterThanOrEqual(.508);
  const pair=input.map((s,i)=>i===5?{...s,metadata:{...s.metadata,protectedPair:true}}:s);
  expect(repairRows(art,recipe,pair).stones).toBe(pair);
});
