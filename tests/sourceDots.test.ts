import {it,expect} from 'vitest';
import {detectDots,pointPlan} from '@/src/lib/rhinestone-engine/artwork/sourceDots';
it('fits one point per round component and asks before moving an entire ring',()=>{
 const widthPx=1201,rgba=new Uint8Array(widthPx**2*4);
 for(let i=0;i<27;i++){
  const a=2*Math.PI*i/27, x=600+45*Math.cos(a),y=600+45*Math.sin(a);
  for(let u=Math.floor(x)-5;u<x+5;u++)for(let v=Math.floor(y)-5;v<y+5;v++)
   if(Math.hypot(u-x,v-y)<4.25)rgba[4*(v*widthPx+u)+3]=255;
 }
 const source=detectDots({widthPx,heightPx:widthPx,rgba});
 expect(source.points).toHaveLength(27);
 expect(pointPlan(source,350,'SS6',undefined,true).stones).toHaveLength(0);
 for(const width of [351,355,360,375,400,500]){
  const p=pointPlan(source,width,'SS6',undefined,true);
  expect(new Set(p.stones.map(s=>s.id)).size).toBe(27);
 }
 expect(pointPlan(source,351,'SS6',2.7,true).stones).toHaveLength(0);
});
