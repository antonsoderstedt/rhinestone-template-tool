import { expect,it } from 'vitest';
import { makeTTF, fontGeometry } from '../src/lib/rhinestone-engine/studio3/stoneFont';
it('writes a valid sfnt checksum and preserves descenders',()=>{
  const f=fontGeometry([{character:'g',points:[{x:0,y:-2},{x:3,y:3}]}],2,1);
  expect(f.bottom<0).toEqual(true);
  const bytes=makeTTF(f,'Sample');
  const view=new DataView(bytes.buffer);
  let sum=0;
  for(let i=0;i<bytes.length;i+=4)sum=(sum+view.getUint32(i))>>>0;
  expect(sum).toEqual(0xb1b0afba);
});
