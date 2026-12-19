import { expect, it } from 'vitest';
import { rimFill } from '@/src/lib/rhinestone-engine/artwork/rimFill';
import { buildRegionField, emptyMask, sampleField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import type { ArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Stone } from '@/src/lib/rhinestone-engine/types';

const recipe: Recipe={profile:'magic-flock-cricut-maker',mode:'large',name:'O',width:60,source:'O',pair:['SS6','SS10']};
function fixture() {
  const grid={originX:0,originY:0,cell:.2,cols:320,rows:320};
  const mask=emptyMask(grid);
  for(let i=0;i<mask.data.length;i++) {
    const d=Math.hypot(i%320-159.5,Math.floor(i/320)-159.5)*.2;
    if(d>=9 && d<=30) mask.data[i]=1;
  }
  const art:ArtworkLayers={grid,scale:1,polylines:[],warnings:[],layers:[{mask,role:'stones',colour:'#111111',areaMm2:2573}]};
  const stones:Stone[]=[];
  for(const [r,n] of [[11,16],[15.4,19],[20.7,23],[28,41]]){
    for(let i=0;i<n;i++) {
      const t=2*Math.PI*i/n;
      stones.push({center:{x:32+r*Math.sin(t),y:32+r*Math.cos(t)},id:String(stones.length),
        stoneSize:'SS10',holeDiameterMm:3.43,metadata:{layerColour:'#111111',partId:'o',locked:r===11||r===28}});
    }
  }
  return {art,stones,field:buildRegionField(mask)};
}
it('keeps identical exterior and opening anchors at equal stock cost and improves the worst sampled void',()=>{
  const {art,stones,field}=fixture();
  stones[22]!.metadata!.locked=true;
  const before=JSON.stringify(stones);
  const a=rimFill(art,recipe,stones);
  expect(JSON.stringify(stones)).toBe(before);
  expect(a.report?.holes).toBe(1);
  expect(a.report!.after.worstMm).toBeLessThan(a.report!.before.worstMm);
  expect(a.stones).toHaveLength(stones.length);
  for(const s of stones.filter(s=>s.metadata?.locked)) expect(a.stones).toContain(s);
  for(const s of a.stones) expect(sampleField(field,s.center.x,s.center.y)).toBeGreaterThan(1.7);
  expect(minimumHoleGap(a.stones)).toBeGreaterThanOrEqual(.508);
  expect(rimFill(art,recipe,stones)).toEqual(a);
});
it('leaves mixed stock, protected markers, mixed layers and frozen files intact',()=>{
  const {art,stones}=fixture();
  const first=stones[0]!;
  for(const change of [{...first,stoneSize:'SS6' as const},{...first,metadata:{protectedPair:true}}]){
    const list=[change,...stones.slice(1)];
    expect(rimFill(art,recipe,list).stones).toBe(list);
  }
  expect(rimFill({...art,layers:[...art.layers,...art.layers]},recipe,stones).stones).toBe(stones);
  for(const s of stones)s.metadata!.locked=true;
  expect(rimFill(art,recipe,stones).stones).toBe(stones);
});
