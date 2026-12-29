import {expect,it} from 'vitest';
import {sheetLayout,vectors,opticalPairs} from '../src/lib/rhinestone-engine/studio3/fontProof';
it('retains descenders and one circle per centre in both formats',()=>{
  const sheet=sheetLayout([{character:'A',points:[{x:0,y:0}]},{character:'g',points:[{x:2,y:3}]}],2);
  expect(sheet.items[1].points[0].y-sheet.items[0].points[0].y).toEqual(3);
  const {svg,dxf}=vectors(sheet,2,'SS6');
  expect(svg.split('<circle').length).toEqual(3);
  expect(dxf.split('CIRCLE').length).toEqual(3);
});
it('respects word breaks and offsets a diagonal pair without moving any stone',()=>{
  const input=[{character:'A',points:[{x:0,y:0}]},{character:'V',points:[{x:0,y:3}]}];
  expect(opticalPairs('AV A',input,1,2,2,.3)).toEqual([-1.35,0]);
  expect(opticalPairs('AA',input,1,2,0,.3)).toEqual([.31]);
});
