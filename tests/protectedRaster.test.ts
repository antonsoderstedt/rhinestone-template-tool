import { expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE } from '@/app/editor/EditorState';
import { preparePlan } from '@/app/editor/auto/compute';
import { generateArtwork } from '@/app/editor/auto/defaultArtwork';
import { sizeLayers } from '@/app/editor/sizeComparison';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';

const trial: Recipe = { name:'Raster',source:'data:image/png;base64,AA==',width:36,
  mode:'large',pair:['SS6','SS10'],design:'balanced',profile:'magic-flock-cricut-maker',autoRows:'protected' };
const tool={...DEFAULT_EDITOR_STATE.svgTool,assetKind:'image' as const,uploadedImageDataUrl:trial.source,
  autoRows:'protected' as const,artworkPlacement:'balanced' as const,targetWidthMm:trial.width,
  autoPolicy:'SS10' as const,autoPair:'SS6+SS10' as const};
function render(w:number,h:number,paint:(x:number,y:number)=>number[]):RasterImage {
  const rgba=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<w*h;i++)rgba.set(paint(i%w+.5,Math.floor(i/w)+.5),4*i);
  return {widthPx:w,heightPx:h,rgba};
}
const black=[0,0,0,255],clear=[0,0,0,0];
// Analytic semicircular lobes and straight sides. No file or browser dependencies.
function heart(pad:number,opening:boolean) {
  const a=80,r=a*Math.SQRT1_2;
  const w=Math.round(a+2*r),h=Math.round(1.5*a+r);
  return render(w+2*pad,h+2*pad,(u,v)=>{
    const x=Math.abs(u-w/2-pad),y=v+a/2-r-pad;
    const inside=x+Math.abs(y-a)<=a || Math.hypot(x-a/2,y-a/2)<=r;
    return inside&&(!opening||Math.hypot(x,y-a)>26)?black:clear;
  });
}
const raster=(image:RasterImage,widthMm=trial.width)=>({type:'raster' as const,image,widthMm});

// Exercise the complete R5-E scale matrix at the mask stage. Full engine passes
// below use smaller physical sizes so CI does not have to lay out 24 large fills.
it.each([50.8,101.6,178,203])('restores only missing silhouettes at %s mm, without filling a deliberate opening',async width=>{
  for(const pad of [0,2,10])for(const hole of [false,true]){
    const src=raster(heart(pad,hole),width);
    const original=await sizeLayers(src,true,false,false);
    const recovered=await sizeLayers(src,true,true,false);
    expect(original.layers).toHaveLength(pad?1:0);
    expect(recovered.layers).toHaveLength(1);
    const m=recovered.layers[0]!.mask;
    if(pad) {
      expect(original.grid).toEqual(recovered.grid);
      const old=original.layers[0]!.mask.data;
      expect(m.data.length).toBe(old.length);
      expect(m.data.every((v,i)=>v===old[i])).toBe(true);
    }
    const mid=Math.floor(m.rows/2)*m.cols+Math.floor(m.cols/2);
    expect(m.data[mid]).toBe(hole?0:1);
  }
},15000);

it('restores the preview and retains the opening in generated artwork',async()=>{
  const image=heart(0,true);
  const {template}=await generateArtwork(tool,image);
  const probe=JSON.parse(String(template.metadata?.protectedProbe));
  expect(probe.recovered).toBe(true);
  expect(probe.mask).toBeTruthy();
  expect(probe.decision).toBe('filled');
  expect(template.stones.length).toBeGreaterThan(10);
  expect(template.stones.every(s=>s.stoneSize==='SS10'&&s.holeDiameterMm===spec('SS10',trial.profile).holeDiameterMm)).toBe(true);
  expect(minimumHoleGap(template.stones)).toBeGreaterThanOrEqual(.508);
  const scale=trial.width/image.widthPx;
  expect(template.stones.every(s=>Math.hypot(s.center.x-10-trial.width/2,
    s.center.y-10-(40+80*Math.SQRT1_2)*scale)>=26*scale-.3)).toBe(true);
},15000);

it('keeps the existing frame and paint when there is already usable input',async()=>{
  const source=raster(heart(10,false));
  const baseline=await sizeLayers(source,true,false,false);
  const {artwork,result}=await preparePlan(source,trial);
  expect(artwork.grid).toEqual(baseline.grid);
  expect(artwork.layers[0]!.areaMm2).toBe(baseline.layers[0]!.areaMm2);
  expect('probe' in result && result.probe.recovered).toBe(false);
  if('probe' in result)expect(result.probe.visible!.width).toBeLessThan(trial.width-1);
},15000);

it('rejects empty or uniform paint and never revives a manually ignored layer',async()=>{
  for(const image of [
    render(64,64,()=>clear),render(64,64,()=>black),render(64,64,()=>[255,255,255,255]),
    render(64,64,(x,y)=>x<1&&y<1?clear:black)
  ])await expect(preparePlan(raster(image),trial)).rejects.toThrow('EMPTY_PROTECTED_MASK');
  const source=raster(heart(0,false));
  const restored=await sizeLayers(source,true,true,false);
  const colour=restored.layers[0]!.colour;
  await expect(preparePlan(source,trial,{layerRoles:{[colour]:'ignore'}})).rejects.toThrow('EMPTY_PROTECTED_MASK');
});

it('respects explicit inversion on a black-and-white upload and keeps transparent regions clear',async()=>{
  const image=render(100,100,(x,y)=>{
    if(x<4||y<4||x>96||y>96)return clear;
    return Math.hypot(x-50,y-50)<26?[255,255,255,255]:black;
  });
  const source={...raster(image),invert:true};
  const before=await sizeLayers(source,true);
  expect(before.layers).toHaveLength(0);
  const {artwork,result}=await preparePlan(source,trial);
  expect('probe' in result && result.probe.recovered).toBe(true);
  expect('probe' in result && result.probe.mask).toBeTruthy();
  const m=artwork.layers[0]!.mask;
  expect(m.data[Math.floor(m.rows/2)*m.cols+Math.floor(m.cols/2)]).toBe(1);
  expect(m.data[Math.floor(m.rows/2)*m.cols+Math.floor(m.cols*.07)]).toBe(0);
},15000);

it('preserves imported dots as six exact source coordinates with fixed hole diameters',async()=>{
  const points=[[16,16],[48,16],[80,16],[16,48],[48,48],[80,48]];
  const image=render(96,64,(x,y)=>points.some(([u,v])=>Math.hypot(x-u!,y-v!)<6)?black:clear);
  const {template}=await generateArtwork(tool,image);
  expect(template.metadata?.protectedDecision).toBe('dots');
  expect(template.stones.map(s=>s.center)).toEqual(points.map(([x,y])=>({x:10+x!*trial.width/96,y:10+y!*trial.width/96})));
  expect(template.stones.every(s=>s.metadata?.locked && s.metadata.sourcePoint &&
    s.holeDiameterMm===spec('SS10',trial.profile).holeDiameterMm)).toBe(true);
},15000);

it('inverts on an opaque background without turning a transparent cutout into paint',async()=>{
  const image=render(100,100,(x,y)=>{
    if(Math.hypot(x-21,y-20)<6)return clear;
    return Math.hypot(x-50,y-50)<20?black:[255,255,255,255];
  });
  const {artwork,result}=await preparePlan({...raster(image),invert:true},trial);
  expect('probe' in result && result.probe.recovered).toBe(false);
  const m=artwork.layers[0]!.mask;
  const at=(x:number,y:number)=>m.data[Math.floor((10+y*.36-m.originY)/m.cell)*m.cols+Math.floor((10+x*.36-m.originX)/m.cell)];
  expect(at(21,20)).toBe(0);
  expect(at(50,50)).toBe(0);
  expect(at(15,50)).toBe(1);
},15000);

it('keeps both opaque colours on transparent artwork in the same frame',async()=>{
  const image=render(100,60,(x,y)=>{
    if(Math.hypot(x-25,y-30)<20)return [255,32,32,255];
    if(Math.hypot(x-75,y-30)<20)return [32,32,255,255];
    return clear;
  });
  const {artwork,result}=await preparePlan({...raster(image),colours:2},trial);
  expect(artwork.layers).toHaveLength(2);
  expect('probe' in result && result.probe.recovered).toBe(false);
  const placed=result.auto!.template.stones;
  expect(new Set(placed.map(s=>s.metadata?.layerColour))).toEqual(new Set(artwork.layers.map(l=>l.colour)));
  expect(minimumHoleGap(placed)).toBeGreaterThanOrEqual(.508);
},15000);

it('requires contrasting visible paint for inverted alpha recovery and honours the selected threshold',async()=>{
  for (const count of [0,1,20]) {
    const image=render(72,72,(x,y)=>{
      if(x<4||y<4||x>68||y>68)return clear;
      return x<4+count && y<4+count?[112,112,112,255]:[235,235,235,255];
    });
    const source={...raster(image),invert:true};
    const normal=await sizeLayers({...source,threshold:128},true,false,false,true);
    const lower=await sizeLayers({...source,threshold:96},true,false,false,true);
    expect(normal.layers).toHaveLength(count===20?1:0);
    expect(lower.layers).toHaveLength(0);
  }
});
