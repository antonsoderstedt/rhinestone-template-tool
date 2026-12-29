import {it,expect} from 'vitest';
import {makeGlyphs} from '../app/studio3/alphabets/source';
import {validateGlyphs} from '../app/studio3/alphabets/data';
import {holes} from '../app/studio3/project';
import {sheetLayout,vectors} from '../src/lib/rhinestone-engine/studio3/fontProof';
import {fontGeometry} from '../src/lib/rhinestone-engine/studio3/stoneFont';

it('keeps individual sizes through import, storage, vectors and font geometry',()=>{
  const points=[{x:4,y:5,ss:'SS6'},{x:10,y:5,ss:'SS10'}];
  const saved:unknown=JSON.parse(JSON.stringify(makeGlyphs('A',points,[0,15],8,'SS6',[])));
  validateGlyphs(saved);
  expect(saved[0].points.map(p=>p.ss)).toEqual(['SS6','SS10']);
  const glyphs=saved.map(g=>({...g,points:g.points.map(p=>({...p,d:holes[p.ss!]}))}));
  const output=vectors(sheetLayout(glyphs,holes.SS6),holes.SS6,'SS6');
  for(const ss of ['SS6','SS10']){
    expect(output.svg).toContain('r="'+holes[ss]/2+'"');
    expect(output.dxf).toContain('8\r\n'+ss+'\r\n100\r\nAcDbCircle');
  }
  const [a,b]=fontGeometry(glyphs,holes.SS6,2).letters[0].points;
  expect(a.r/b.r).toBeCloseTo(holes.SS6/holes.SS10,2);
  expect(()=>makeGlyphs('A',[points[0],{...points[1],x:6.9}],[0,15],8,'SS6',[])).toThrow(/tätt/);
  expect(()=>validateGlyphs([{character:'A',points:[{x:0,y:0,ss:'fake'}]}])).toThrow();
});
