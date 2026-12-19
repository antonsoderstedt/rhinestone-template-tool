import { expect, it } from 'vitest';
import { artworkShapes } from '@/app/lib/artworkShapes';
import { GALLERY_SHAPES } from '@/app/lib/shapeGallery';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { hybridRegions } from '@/src/lib/rhinestone-engine/artwork/hybridRows';
import { protectedParts, protectedIntent, registeredArtwork, transferDetails } from '@/src/lib/rhinestone-engine/artwork/protectedArtwork';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Stone } from '@/src/lib/rhinestone-engine/types';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { emptyMask, type Grid } from '@/src/lib/rhinestone-engine/artwork/regionField';
import type { ArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';

const recipe: Recipe = { name:'Subject', source:'test', width:100, pair:['SS6','SS10'], mode:'large',
  profile:'magic-flock-cricut-maker', design:'balanced' };
const colour='#111111';
function dot(x:number,y:number,partId='eyes'):Stone {
  return {id:x+'-'+y,center:{x,y},stoneSize:'SS10',holeDiameterMm:spec('SS10',recipe.profile).holeDiameterMm,
    metadata:{partId,layerColour:colour,stoneColour:colour}};
}
function mask(inside:(x:number,y:number)=>boolean):ArtworkLayers {
  const grid:Grid={originX:-2,originY:-2,cell:.25,cols:176,rows:176};
  const m=emptyMask(grid);
  let count=0;
  for(let i=0;i<m.data.length;i++){
    const x=(i%grid.cols+.5)*grid.cell-2, y=(Math.floor(i/grid.cols)+.5)*grid.cell-2;
    if(inside(x,y)){m.data[i]=1;count++;}
  }
  return {grid,scale:1,polylines:[],warnings:[],layers:[{mask:m,colour,role:'stones',areaMm2:count*grid.cell**2}]};
}
const solid=mask((x,y)=>x>=0&&y>=0&&x<40&&y<40);
const ink=mask((x,y)=>x>10&&x<30&&y>=16&&y<22);
const rim=[dot(2,2,'edge'),dot(6.5,2,'edge')];
const interior=[dot(17,18),dot(23,18)];
const base=[...rim,...interior];
const row=[dot(12,18),dot(16.2,18),dot(20.4,18),dot(24.6,18),dot(28.8,18)];

it.each(['small','large'] as const)('distinguishes both real gallery hearts and keeps counter geometry for %s',async mode=>{
  const width=mode==='small'?100:101.6;
  for(const [shapes,role] of [[artworkShapes,'line'],[GALLERY_SHAPES,'filled']] as const){
    const svg=shapes.find(s=>s.id==='heart')!.svg;
    const art=await sizeLayers({type:'svg',svg,widthMm:width},true);
    const intent=protectedIntent(art,{...recipe,mode,width,source:svg});
    expect(intent.role).toBe(role);
    expect(intent.parts.every(p=>p.role===role)).toBe(true);
    expect(intent.visible!.width).toBeGreaterThan(width*.95);
    if(role==='line')expect(intent.parts.some(p=>p.holes.length)).toBe(true);
  }
});

it('measures visible paint independently of ignored background, flags conflicting roles and preserves holes',()=>{
  const mixed=mask((x,y)=>(x>=1&&y>=1&&x<22&&y<23&&Math.hypot(x-10,y-10)>2)||(x>30&&x<32&&y>2&&y<31));
  mixed.layers.push({...solid.layers[0]!,colour:'#ffffff',role:'ignore'});
  const intent=protectedIntent(mixed,recipe);
  expect(intent.visible).toEqual({x:1,y:1,width:31,height:30});
  expect(intent.parts).toHaveLength(2);
  expect(intent.parts[0]!.holes[0]!.radius).toBeGreaterThan(1);
  expect(intent.role).toBe('uncertain');
  expect(protectedIntent({...mixed,layers:[]},recipe).visible).toBeNull();
});

it('rejects misaligned masks, changed scale or a displaced frame',()=>{
  expect(registeredArtwork(solid,ink)).toBe(true);
  for(const other of [{...ink,scale:1.02},{...ink,grid:{...ink.grid,originY:.3}},
    {...ink,layers:[{...ink.layers[0]!,mask:{...ink.layers[0]!.mask,cell:.21}}]}]){
    expect(registeredArtwork(solid,other)).toBe(false);
    expect(transferDetails(solid,recipe,base,other,row).stones).toEqual(base);
  }
});

it('transfers a complete interior stroke without modifying the original frame, coordinates or inputs',()=>{
  const before=JSON.stringify([base,row]);
  const result=transferDetails(solid,recipe,base,ink,row);
  expect(result.changed).toBe(true);
  expect(result.stones.slice(0,2)).toEqual(rim);
  expect(result.stones.slice(2).map(s=>s.center)).toEqual(row.map(s=>s.center));
  expect(transferDetails(solid,recipe,base,ink,row)).toEqual(result);
  expect(JSON.stringify([base,row])).toBe(before);
});

it('aborts rather than dropping an unmatched feature, conflicting row, requested colour or size',()=>{
  for(const candidates of [[],row.slice(0,2),[...row,dot(21,18)],
    row.map(s=>({...s,metadata:{...s.metadata,layerColour:'#abacef'}})),
    row.map(s=>({...s,stoneSize:'SS6' as const}))]){
    expect(transferDetails(solid,recipe,base,ink,candidates).stones).toEqual(base);
  }
  for(const original of [[...base,dot(17,28)],base.map(s=>({...s,metadata:{...s.metadata,locked:true}}))]){
    expect(transferDetails(solid,recipe,original,ink,row).stones).toEqual(original);
  }
});

it('keeps negative space and refuses to clip a connected equal-width donor at the border',()=>{
  const hole=mask((x,y)=>x>=0&&y>=0&&x<40&&y<40&&Math.hypot(x-20,y-18)>2);
  expect(transferDetails(hole,recipe,base,ink,row).stones).toEqual(base);
  const extended=mask((x,y)=>x>0&&x<30&&y>=16&&y<22);
  const connected=[dot(2,18,'other'),dot(6.5,18,'other'),...row];
  expect(transferDetails(solid,recipe,base,extended,connected).stones).toEqual(base);
});

it('does not replace a previously accepted pair, even when the new row passes all geometric checks',()=>{
  const paired=base.map(s=>({...s,metadata:{...s.metadata,protectedPair:interior.includes(s)}}));
  const result=transferDetails(solid,recipe,paired,ink,row);
  expect(result.reason).toBe('locked');
  expect(result.stones).toBe(paired);
});

it('checks clearance across the seam with the retained rim before committing the full row',()=>{
  const near=mask((x,y)=>x>10&&x<30&&y>=4&&y<6);
  const old=[dot(12,2,'edge'),dot(22,2,'edge')];
  const next=row.map(s=>({...s,center:{...s.center,y:5}}));
  const result=transferDetails(solid,recipe,old,near,next);
  expect(result.reason).toBe('collision');
  expect(result.stones).toBe(old);
});

it('handles multiple isolated equal-width strokes as a single transaction and rejects a missing side',()=>{
  const twin=mask((x,y)=>x>10&&x<30&&(Math.abs(y-18)<1 || Math.abs(y-26)<1));
  const second=row.map(s=>dot(s.center.x,26,'other'));
  expect(transferDetails(solid,recipe,base,twin,[...row,...second]).changed).toBe(true);
  expect(transferDetails(solid,recipe,base,twin,row).stones).toBe(base);
});

it.each(['small','large'] as const)('reads uploaded SVG and raster heart silhouettes with an intentional opening in %s mode',async mode=>{
  const width=mode==='small'?100:101.6;
  const svg='<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="M50 92L8 45Q0 0 50 21Q100 0 92 45Z M42 35H58V51H42Z"/></svg>';
  const rgba=new Uint8ClampedArray(200*200*4);
  for(let i=0;i<200*200;i++){
    const x=(i%200-100)/65,y=(100-Math.floor(i/200))/65;
    if((x*x+y*y-1)**3<=x*x*y*y*y && x*x+y*y>.035) rgba[i*4+3]=255;
  }
  const image={widthPx:200,heightPx:200,rgba};
  const vector=await sizeLayers({type:'svg',svg,widthMm:width},true);
  const raster=await sizeLayers({type:'raster',image,widthMm:width},true,true);
  for(const a of [vector,raster]){
    const intent=protectedIntent(a,{...recipe,mode,width});
    expect(intent.role).toBe('filled');
    expect(intent.parts[0]!.holes).toHaveLength(1);
    expect(intent.visible!.width).toBeLessThanOrEqual(width+a.grid.cell);
  }
});

it('binds an opening to the selected base, without a donor row taking ownership',()=>{
  const ring=mask((x,y)=>x>0&&x<40&&y>0&&y<40&&Math.hypot(x-20,y-20)>10);
  const regions=hybridRegions(ring,recipe);
  const {parts}=protectedIntent(ring,recipe,regions);
  const extras=row.map(s=>({...s,center:{...s.center,y:6},metadata:{...s.metadata,hybridSource:'ink'}}));
  const owner=protectedParts(parts,regions,[...extras,dot(20,9.5,'rim')]);
  expect(owner[0]!.id).toBe('rim');
  expect(owner[0]!.holes[0]!.radius).toBeGreaterThan(8);
  expect(owner[0]!.holes[0]!.radius).toBeLessThan(9.4);
  expect(protectedParts(parts,regions,extras)[0]!.holes).toEqual([]);
});

it('does not label the interior paint of a nested shape as empty space',()=>{
  const ring=mask((x,y)=>x>0&&x<40&&y>0&&y<40&&Math.hypot(x-20,y-20)>10);
  const centre=mask((x,y)=>Math.hypot(x-20,y-20)<6);
  ring.layers.push({...centre.layers[0]!,colour:'#0000ff'});
  const intent=protectedIntent(ring,recipe);
  expect(intent.parts).toHaveLength(2);
  expect(intent.parts.flatMap(p=>p.holes)).toEqual([]);
});
