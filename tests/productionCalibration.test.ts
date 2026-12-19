import {createDxfExport,createEpsExport} from '../src/lib/rhinestone-engine/export/vectorExport';
import {createRepeatableSheet} from '../src/lib/rhinestone-engine/sheet/repeatableSheet';
import { describe,expect,it } from 'vitest';
import { fitGenerated, applyMeasuredHoles, coversTemplate, carryApproval } from '../src/lib/rhinestone-engine/profiles/productionCalibration';
import { checkExportReadiness, createBasicSvgExport, type RhinestoneTemplate } from '../src/lib/rhinestone-engine';
const profile={ approvedAt:'2026-01-02T00:00:00Z',materialProfileId:'magic-flock-cricut-maker', overrides:[{stoneSize:'SS10',holeDiameterMm:3.55}] };
const art:RhinestoneTemplate={unit:'mm',id:'aa',name:'case',stones:[0,1].map(n=>({id:'s'+n,center:{x:n*4,y:0},stoneSize:'SS10',holeDiameterMm:3.43}))};
describe('production measurements',()=>{
 it('changes exported radii without mutating source and catches the resulting tight gap',()=>{
   const out=applyMeasuredHoles(art,profile);
   expect(art.stones[0]?.holeDiameterMm).toBe(3.43);
   expect(createBasicSvgExport(out).match(/r="1.775"/g)).toHaveLength(2);
   expect(checkExportReadiness(out,{approvedCalibrationProfile:profile}).ready).toBe(false);
   expect(coversTemplate(out,profile)).toBe(true);
 });
 it('requires every size, correct material, valid measurements and current approval',()=>{
  for (const p of [null,{...profile,approvedAt:undefined},{...profile,recheckRequestedAt:'2026-02-02'}, {...profile,materialProfileId:'other'}, {...profile,overrides:[{stoneSize:'SS20',holeDiameterMm:5.25}]},{...profile,overrides:[...profile.overrides,...profile.overrides]}]){
    expect(coversTemplate(applyMeasuredHoles(art,p),p)).toBe(false);
    expect(checkExportReadiness(art,{approvedCalibrationProfile:p}).issues.some(i=>i.code==='REQUIRES_APPROVED_CALIBRATION_PROFILE')).toBe(true);
  }
  expect(coversTemplate({...art,stones:[...applyMeasuredHoles(art,profile).stones,{...art.stones[0]!,stoneSize:'SS6'}]},profile)).toBe(false);
 });
 it('never resizes fixed imported holes or certifies unidentified diameters',()=>{
   const f={...art,stones:art.stones.map(s=>({...s,metadata:{importedDiameterMm:3.43}}))};
   expect(applyMeasuredHoles(f,profile)).toEqual(f);
   expect(coversTemplate(f,profile)).toBe(false);
   expect(coversTemplate({...f,stones:f.stones.map(s=>({...s,holeDiameterMm:3.55,metadata:{unidentifiedDiameter:true}}))},profile)).toBe(false);
 });
 it('revokes an old sign-off if a dimension changes',()=>{
   expect(carryApproval(profile,profile)).toBe(profile.approvedAt);
   expect(carryApproval(profile,{...profile,overrides:[{stoneSize:'SS10',holeDiameterMm:3.45}]})).toBeUndefined();
 });
});

it.each(['grid','hex','diagonal','scatter'] as const)('uses measured holes on %s garment sheets', pattern=>{
  const sheet=createRepeatableSheet({stoneSize:'SS10', widthMm:55,heightMm:60, pattern,holeDiameterMm:3.55});
  expect(coversTemplate(sheet.template,profile)).toBe(true);
});

it('reflows generated stones only, conserving every ID when measured holes need more room',()=>{
 const fixed=applyMeasuredHoles(art,profile);
 const result=fitGenerated(fixed);
 expect(result.stones.map(s=>s.id)).toEqual(fixed.stones.map(s=>s.id));
 expect(checkExportReadiness(result,{approvedCalibrationProfile:profile}).ready).toBe(true);
 expect(fitGenerated({...fixed,source:'vendor'}).stones).toBe(fixed.stones);
});

it('keeps measured diameter and units in DXF and EPS',()=>{
 const updated=fitGenerated(applyMeasuredHoles(art,profile));
 const dxf=createDxfExport(updated);
 expect(dxf.split(/\r?\n/).filter((v,i,rows)=>rows[i-1]==='40' && v==='1.775')).toHaveLength(2);
 const radii=[...createEpsExport(updated).matchAll(/([\d.]+) 0 360 arc stroke/g)].map(m=>Number(m[1])*25.4/72);
 expect(radii).toHaveLength(2);
 expect(radii[0]).toBeCloseTo(1.775,3);
});
