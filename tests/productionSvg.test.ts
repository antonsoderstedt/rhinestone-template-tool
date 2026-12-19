import { describe, expect, it } from 'vitest';
import { createBasicSvgExport, createImportedTemplate, type RhinestoneTemplate } from '../src/lib/rhinestone-engine';
import { autoProject } from '../src/lib/rhinestone-engine/project/autoProject';
import { manifest, proof } from '../src/lib/rhinestone-engine/exportQa/autoProof';
import { getRecommendedHoleDiameter } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { verifyCutSheets } from '../src/lib/rhinestone-engine/exportQa/cutSheets';

const design: RhinestoneTemplate = {
  id: 'm', name: 'Ä & Ö', unit: 'mm',
  stones: [
    { id: 's&1', center: {x:-4.001, y:3.1415999}, stoneSize:'SS10', holeDiameterMm:3.54, metadata:{stoneColour:'#FFDDFF',partId:'one'} },
    { id: 's2', center: {x:4, y:9}, stoneSize:'SS20', holeDiameterMm:5.283, metadata:{layerColour:'#ab1234'} },
  ]
};
const profile = {materialProfileId:'magic-flock-cricut-maker', approvedAt:'2026-01-01', overrides: design.stones.map(({stoneSize,holeDiameterMm})=>({stoneSize,holeDiameterMm}))};
const options = {decimalPlaces:6, paddingMm:3, includeGuideBox:true, includeLabels:true};
const config = {...options, profile};
const svg = createBasicSvgExport(design,options);

describe('production read-back of actual SVG files',()=>{
  it('round-trips explicit sizes, colours, negative origin, grouping and calibrated radii',()=>{
    expect(verifyCutSheets(design,[svg],config)).toEqual({count:2,sheets:1,production:true});
    const {template}=createImportedTemplate({svgText:svg,defaultStoneSizeId:'SS6'});
    expect(template.stones.map(s=>[s.stoneSize,s.metadata?.stoneColour,s.holeDiameterMm])).toEqual([['SS10','#ffddff',3.54],['SS20','#ab1234',5.283]]);
  });
  it('rejects a wrong calibration and requires an explicit marked test file',()=>{
    for(const invalid of [null,{...profile,materialProfileId:'other'},{...profile,recheckRequestedAt:'today'},{...profile,overrides:profile.overrides.slice(1)}]){
      expect(()=>verifyCutSheets(design,[svg],{...config,profile:invalid})).toThrow();
    }
    const test = createBasicSvgExport(design,{...options,uncalibratedOverride:true});
    expect(()=>verifyCutSheets(design,[test],config)).toThrow();
    expect(()=>verifyCutSheets(design,[svg],{...config,uncalibratedOverride:true})).toThrow();
    expect(verifyCutSheets(design,[test],{...options,uncalibratedOverride:true})).toMatchObject({production:false});
    expect(()=>verifyCutSheets({...design,metadata:{materialProfileId:'other'}},[svg],config)).toThrow();
  });
  it('rejects changed units, canvas, id, size, colour, actual radius, transforms, hidden or extra cuts',()=>{
    for(const broken of [svg.replace('mm"','pt"'),svg.replace('viewBox="','viewBox="4 '),
      svg.replace('data-stone-id="s2"', 'data-stone-id="x"'), svg.replace('SS20','SS10'),
      svg.replace('#ffddff','#003300'),svg.replace('r="1.77"','r="1.76"'),
      svg.replace('<g id="piece-1"','<g transform="scale(2)" id="piece-1"'),svg.replace('<circle','<circle display="none"'),
      svg.replace('</svg>','<path d="M0 0L1 0"/></svg>')]){
      expect(broken).not.toEqual(svg);
      expect(()=>verifyCutSheets(design,[broken],config)).toThrow();
    }
  });
  it('checks remaining material after rounding rather than trusting unrounded centres',()=>{
    const t:RhinestoneTemplate = {...design,stones:[0.00051,2.86349].map((x,i)=>({id:String(i),center:{x,y:x},holeDiameterMm:3.54,stoneSize:'SS10'}))};
    expect(2.86298*Math.SQRT2-3.54).toBeGreaterThan(.508);
    expect(()=>verifyCutSheets(t,[createBasicSvgExport(t,{...options,decimalPlaces:3})],{...config,decimalPlaces:3})).toThrow(/spacing/);
    expect(verifyCutSheets(t,[createBasicSvgExport(t,options)],config).production).toBe(true);
  });
  it('checks all sheets together, rejecting omissions, overlaps and duplicate sheets',()=>{
    const split={...config,separateLayers:true};
    const files=design.stones.map(s=>createBasicSvgExport({...design,stones:[s]},options));
    expect(verifyCutSheets(design,files,split).sheets).toBe(2);
    expect(()=>verifyCutSheets(design,[svg],split)).toThrow();
    expect(()=>verifyCutSheets(design,files.slice(1),split)).toThrow();
    expect(()=>verifyCutSheets(design,files.concat(files),split)).toThrow();
    const touching={...design,stones:design.stones.map(s=>({...s,center:{x:1,y:2}}))};
    const layers=touching.stones.map(s=>createBasicSvgExport({...touching,stones:[s]},options));
    expect(()=>verifyCutSheets(touching,layers,split)).toThrow(/registration/);
  });
});

it('checks every supported size in the same calibrated design, even an odd thousandth',()=>{
  const sizes=['SS6','SS8','SS10','SS12','SS16','SS20'] as const;
  const stones=sizes.map((stoneSize,i)=>({stoneSize,id:stoneSize,holeDiameterMm:getRecommendedHoleDiameter(stoneSize),center:{x:7*i,y:3}}));
  const overrides=stones.map(({stoneSize,holeDiameterMm})=>({stoneSize,holeDiameterMm}));
  const t={...design,stones};
  expect(verifyCutSheets(t,[createBasicSvgExport(t,options)],{...options,profile:{...profile,overrides}}).count).toBe(6);
});

it('does not silently approve an unresolved size when a test file is opened again',()=>{
  const t={...design,stones:design.stones.map(s=>({...s,metadata:{unidentifiedDiameter:true}}))};
  const trial=createBasicSvgExport(t,{...options,uncalibratedOverride:true});
  const imported=createImportedTemplate({svgText:trial,defaultStoneSizeId:'SS10'});
  expect(imported.unidentifiedCount).toBe(2);
  expect(()=>verifyCutSheets(imported.template,[createBasicSvgExport(imported.template,options)],config)).toThrow(/approval/);
});

it('only accepts declared rectangular frames and retains the guide',()=>{
  const t:RhinestoneTemplate={...design,cutShapes:[{type:'rect',id:'a',x:-10,y:-10,widthMm:50,heightMm:50,cornerRadiusMm:3}]};
  const file=createBasicSvgExport(t,options);
  expect(verifyCutSheets(t,[file],config).production).toBe(true);
  for(const broken of [file.replace('width="50"','width="49"'), file.replace('<rect','<rect/><rect')]){
    expect(()=>verifyCutSheets(t,[broken],config)).toThrow();
  }
});

it('keeps mirrored Auto packs trial-only and rejects drift at read-back',()=>{
  const p=autoProject({name:'Trial',source:'<svg/>',width:100,profile:profile.materialProfileId,pair:['SS10','SS20'],
    mode:'both',measurements:{SS10:3.54,SS20:5.283}},design.stones,'sample');
  const pack=proof(p,50,true);
  expect(JSON.parse(manifest(p,pack))).toMatchObject({status:'PROV',registrationMm:.2,production:false});
  expect(()=>manifest(p,{...pack,padding:2})).toThrow();
  const sheet=pack.files[0]!;
  sheet.originX+=.001;
  expect(()=>manifest(p,pack)).toThrow();
});
