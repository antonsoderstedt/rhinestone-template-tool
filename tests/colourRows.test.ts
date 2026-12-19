import {expect, it} from 'vitest';
import { jointColours } from '../src/lib/rhinestone-engine/artwork/colourRows';
import { emptyMask } from '../src/lib/rhinestone-engine/artwork/regionField';
import { minimumHoleGap } from '../src/lib/rhinestone-engine/quality/artworkQuality';
import type { ArtworkLayers } from '../src/lib/rhinestone-engine/artwork/layers';
import type {Recipe} from '../src/lib/rhinestone-engine/project/autoProject';
import type {Stone} from '../src/lib/rhinestone-engine/types';

const recipe:Recipe={name:'bands',source:'svg',width:60,pair:['SS6','SS10'],mode:'large',profile:'magic-flock-cricut-maker'};
const grid={cell:.25,cols:260,rows:172,originX:20,originY:30};
function bands():ArtworkLayers {
  const layers=['#ff6600','#4433aa','#102010'].map((colour,j)=>{
    const mask=emptyMask(grid);
    let areaMm2=0;
    for(let i=0;i<mask.data.length;i++){
      const x=i%grid.cols/4,y=Math.floor(i/grid.cols)/4;
      if(x<2||y<2||x>=62||y>=41||Math.hypot(x-13,y-17)<6)continue;
      if((x<30?0:x<34?2:1)===j){mask.data[i]=1;areaMm2+=1/16;}
    }
    return {mask,areaMm2,colour,role:'stones' as const};
  });
  return {grid,layers,scale:1,polylines:[],warnings:[]};
}
const fixed:Stone[]=Array.from({length:9},(_,i)=>({id:'c'+i,center:{x:52,y:34+i*4.2},stoneSize:'SS10',holeDiameterMm:3.43,metadata:{locked:true,layerColour:'#102010',stoneColour:'#102010'}}));
it('plans complete runs on either side of a fixed contour, in the original frame',()=>{
  const a=bands();
  const result=jointColours(a,recipe,fixed);
  expect(result.best).toBeDefined();
  const stones=result.best!.stones;
  expect(stones.filter(s=>s.metadata?.layerColour==='#102010')).toEqual(fixed);
  expect(stones.length).toBeGreaterThan(90);
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  for(const s of stones){
    const c=s.metadata?.layerColour;
    expect(c==='#ff6600'?s.center.x<50:c==='#4433aa'?s.center.x>=54:s.center.x===52).toBe(true);
    expect(Math.hypot(s.center.x-33,s.center.y-47)).toBeGreaterThanOrEqual(7.4);
  }
  expect(jointColours(a,recipe,fixed)).toEqual(result);
});
it('keeps distinct field and dominant alternatives and refuses partial or misregistered output',()=>{
  const a=bands();
  const r=jointColours(a,recipe,[]);
  expect(r.meet?.stones.length).toBeGreaterThan(0);
  expect(r.dominant?.stones.length).toBeGreaterThan(0);
  expect(jointColours(a,recipe,[fixed[0]!,{...fixed[0]!,id:'other'}]).best).toBeUndefined();
  a.layers[1]!.mask.originX+=1;
  expect(jointColours(a,recipe,[]).best).toBeUndefined();
});
it('does not silently drop a colour, reintroduce ignored paint or invent a stock pair',()=>{
  const a=bands();
  expect(jointColours(a,{...recipe,mode:'both'},[]).best).toBeUndefined();
  a.layers[2]!.mask.data.fill(0);
  a.layers[2]!.mask.data[1000]=1;
  expect(jointColours(a,recipe,[]).best).toBeUndefined();
  a.layers[2]!.role='ignore';
  const p=jointColours(a,recipe,[]).best!;
  expect(new Set(p.stones.map(s=>s.metadata?.layerColour))).toEqual(new Set(['#ff6600','#4433aa']));
});

it('retains the authored divider and validates colour sheets in both assembly directions', async()=>{
  const {preparePlan}=await import('../app/editor/auto/compute');
  const {proof,verifyProof}=await import('../src/lib/rhinestone-engine/exportQa/autoProof');
  const {autoProject}=await import('../src/lib/rhinestone-engine/project/autoProject');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 44"><ellipse cx="22" cy="22" rx="18" ry="20" fill="#aa4400"/><ellipse cx="42" cy="22" rx="18" ry="20" fill="#449911"/><path d="M32 6V38" stroke="#101020" stroke-width="4" fill="none"/></svg>';
  const job={...recipe,autoRows:'protected' as const,source:svg,design:'balanced' as const};
  const source={type:'svg' as const,svg,widthMm:recipe.width};
  const {result}=await preparePlan(source,job,undefined,undefined,true);
  const stones=result.auto!.template.stones;
  expect(new Set(stones.map(s=>s.metadata?.stoneColour)).size).toBe(3);
  const divider=(a:Stone[])=>a.filter(s=>s.metadata?.layerColour==='#101020').map(s=>s.center);
  expect(divider(stones).length).toBeGreaterThan(3);
  const p=autoProject(job,stones,'protected');
  for(const mirror of [true,false]){
    const files=proof(p,280,mirror);
    expect(files.files.length).toBe(3);
    expect(verifyProof(p,files).count).toBe(stones.length);
  }
  const canvas=await preparePlan(source,job);
  expect(canvas.result.auto!.template.stones).toEqual(stones);
},30000);
