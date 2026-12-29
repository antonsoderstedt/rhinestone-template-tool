import {it,expect} from 'vitest';
import {styleDistance,assignSize,localContrast} from '../src/lib/rhinestone-engine/studio3/fontMatching';
it('distinguishes a filled centre from a border with the same count and height',()=>{
  const a=[{x:0,y:0},{x:0,y:4},{x:4,y:4},{x:4,y:0}];
  const b=[...a.slice(0,3),{x:2,y:2}];
  expect(styleDistance(a,a.map(p=>({x:p.x*2+10,y:p.y*2})),2)<styleDistance(a,b,2)).toEqual(true);
});
it('selects only allowed sizes and flags ambiguous diameters',()=>{
  const holes={SS6:2.54,SS10:3.43};
  expect(assignSize(3.41,holes,['SS6','SS10']).ss).toEqual('SS10');
  expect(assignSize(2.99,holes,['SS6','SS10']).uncertain).toEqual(true);
  expect(assignSize(2,holes,[]).ss).toEqual(undefined);
});
it('enhances pale marks without turning a uniform field into noise',()=>{
  const pixels=new Uint8ClampedArray(64*64*4).fill(180);
  for(let i=0;i<64*64;i++)pixels[i*4+3]=255;
  for(let i=0;i<300;i++)pixels.fill(219,i*4,i*4+3);
  const out=localContrast(pixels,64,64);
  expect(out[0]>210&&out[350*4]<50).toEqual(true);
});
