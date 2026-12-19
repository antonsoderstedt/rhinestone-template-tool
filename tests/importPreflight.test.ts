import { describe, expect, it } from 'vitest';
import { createImportedTemplate, validateRhinestoneTemplate, type RhinestoneTemplate } from '../src/lib/rhinestone-engine/index';
import { inspectImport, makeImportCopy, confirmSourceWidth } from '../src/lib/rhinestone-engine/templateImport/preflight';

const input = (x=3.5): RhinestoneTemplate => ({
  id:'sample', name:'Original', unit:'mm', stones:[
    { id:'blue',center:{x:0,y:0},holeDiameterMm:3.43,stoneSize:'SS10',metadata:{stoneColour:'#0000ff'} },
    { id:'red',center:{x,y:0},holeDiameterMm:3.43,stoneSize:'SS10',metadata:{stoneColour:'#ff0000'} },
    { id:'third',center:{x:x+2,y:0},holeDiameterMm:2.54,stoneSize:'SS6' },
  ]
});
describe('R05 · preflight before committing a source',()=>{
  it('distinguishes spacing from overlap, and only moves centres of the copy',()=>{
    const source=input();
    const seen=inspectImport(source);
    expect(seen).toMatchObject({overlaps:1,tight:1,minGapMm:0.508});
    expect(seen.worst?.first.id).toBe('red');
    const changed=makeImportCopy(source,seen.suggestedScale!);
    expect(changed.stones.map(x=>x.holeDiameterMm)).toEqual([3.43,3.43,2.54]);
    expect(changed.stones[0]!.metadata?.stoneColour).toBe('#0000ff');
    expect(changed.widthMm).toBeGreaterThan(seen.widthMm);
    expect(inspectImport(changed)).toMatchObject({overlaps:0,tight:0,suggestedScale:null});
    expect(source).toEqual(input());
    expect(validateRhinestoneTemplate(changed,{minGapMm:0.508}).valid).toBe(true);
  });
  it('offers no spacing change for coincident centres',()=>{
    expect(inspectImport(input(0)).suggestedScale).toBeNull();
  });
  it('matches full validation on mixed radii and several gap requirements',()=>{
    for(const mm of [0.2,0.508,1.3]){
      const source=input(4.1);
      const review=inspectImport(source,mm);
      expect(review.overlaps+review.tight).toEqual(validateRhinestoneTemplate(source,{minGapMm:mm}).issues.length);
    }
  });
  it('only correcting an uncertain source scale also corrects the hole diameters',()=>{
    const svgText='<svg viewBox="0 0 384 384"><circle cx="48" cy="48" r="6.48"/><circle cx="96" cy="48" r="6.48"/></svg>';
    const r=createImportedTemplate({svgText,defaultStoneSizeId:'SS10'});
    const t=confirmSourceWidth(r.template,16.129);
    expect(t.stones[1]!.center.x).toBeCloseTo(12.7);
    expect(t.stones[0]!.holeDiameterMm).toBeCloseTo(3.429);
    expect(t.widthMm).toBeCloseTo(16.129);
  });
});
