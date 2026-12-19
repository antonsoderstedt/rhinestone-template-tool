'use client';
import {useEffect,useMemo,useState} from 'react';
import {lengthMm} from '@/src/lib/rhinestone-engine/svg/svgImport';
import {spec} from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import {detectDots,pointPlan,type DotSource} from '@/src/lib/rhinestone-engine/artwork/sourceDots';
import {decodeRasterImageDataUrl} from '../../lib/rasterImageDecode';
import {useT} from '../../lib/i18n';
import type {Stone,StoneSizeId} from '@/src/lib/rhinestone-engine/types';

export function originalSize(svg?:string|null){
 const root=svg?.match(/<svg\b[^>]*>/i)?.[0];
 if(!root)return;
 const attr=(name:string)=>new RegExp('\\s'+name+'\\s*=\\s*["\x27]([^"\x27]+)','i').exec(root)?.[1];
 const width=lengthMm(attr('width')), height=lengthMm(attr('height'));
 if(width&&height&&width>0&&height>0)return {width,height};
}
function bounds(stones:Stone[],visible:boolean){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
 for(const s of stones){
  const radius=(visible?spec(s.stoneSize).visible:s.holeDiameterMm)/2;
  l=Math.min(l,s.center.x-radius);r=Math.max(r,s.center.x+radius);
  t=Math.min(t,s.center.y-radius);b=Math.max(b,s.center.y+radius);
 }
 return [r-l,b-t];
}
const mm=(values:number[])=>values.map(v=>Number(v.toFixed(2))).join(' × ')+' mm';

export function SourceDimensions({svg,image,width,recommended,resize,stones,padding,stoneSize,diameter,apply}:{
 svg?:string|null;image?:string|null;width:number;recommended?:{widthMm:number;heightMm:number}|null;
 resize:(w:number,h:number)=>void; stones?:Stone[];padding:number;stoneSize?:StoneSizeId;diameter?:number;apply:(stones:Stone[],height:number)=>void;
}){
 const t=useT(),original=originalSize(svg);
 const [scan,setScan]=useState<{image:string;source:DotSource}>();
 const [align,setAlign]=useState(false);
 useEffect(()=>{
  let cancelled=false;
  if(image)void decodeRasterImageDataUrl(image).then(bitmap=>{
    if(!cancelled){setScan({image,source:detectDots(bitmap)});setAlign(false);}
  }).catch(()=>{if(!cancelled)setScan(undefined);});
  return ()=>{cancelled=true;};
 },[image]);
 const source=scan?.image===image?scan?.source:undefined;
 const plan=useMemo(()=>source&&source.points.length>=2&&stoneSize?pointPlan(source,width,stoneSize,diameter,align):undefined,[align,diameter,source,stoneSize,width]);
 const holes=stones?.length?bounds(stones,false):undefined;
 if(!svg&&!image)return null;
 return <div className="space-y-2 text-xs leading-5 text-ink-secondary">
  <div className="flex flex-wrap gap-1">
    {original&&<button type="button" className="rounded border border-border px-2" onClick={()=>resize(original.width,original.height)}>{t('Original')} · {mm([original.width,original.height])}</button>}
    {recommended&&<button type="button" className="rounded border border-border px-2" onClick={()=>resize(recommended.widthMm,recommended.heightMm)}>{t('Recommended')} · {mm([recommended.widthMm,recommended.heightMm])}</button>}
    <button type="button" className="rounded border border-border px-2" onClick={e=>e.currentTarget.parentElement?.parentElement?.nextElementSibling?.querySelector('input')?.focus()}>{t('Custom')}</button>
  </div>
  <details><summary className="cursor-pointer">{t('What do the dimensions mean?')}</summary>
   <p>{t('Auto suggests 100–280 mm based on detail and stone size. Enter a custom width below. Images include transparent margins. SVG placement follows the visible artwork.')}</p>
   {holes&&stones&&<dl>
    <dt>{t('Visible stones')}</dt><dd>{mm(bounds(stones,true))}</dd>
    <dt>{t('Outer edges of holes')}</dt><dd>{mm(holes)}</dd>
    <dt>{t('Sheet including margin')}</dt><dd>{mm(holes.map(v=>v+2*padding))}</dd>
   </dl>}
  </details>
  {source&&source.points.length>=2&&<details open={source.rejected===0} className="rounded border border-border p-2">
    <summary className="cursor-pointer">{t('Import dots')} · {source.points.length}</summary>
    {source.rejected>0?<p>{t('Other shapes detected. Isolate the dots before importing.')}</p>:!plan?<p>{t('Choose one size to place one stone per dot.')}</p>:<>
      {plan.canAlign&&<label className="flex items-start gap-2"><input type="checkbox" checked={align} onChange={e=>setAlign(e.target.checked)}/>{t('Align the ring by moving centres less than 0.45 pixels')}</label>}
      <p>{t('Placed {n}. Missing {lost}. Minimum width {width} mm.',{n:plan.stones.length,lost:source.points.length-plan.stones.length,width:plan.minWidth})}</p>
      {!plan.stones.length&&plan.minWidth<=1000&&<button type="button" className="underline" onClick={()=>resize(plan.minWidth,plan.minWidth*source.height/source.width)}>{t('Increase width to avoid collisions')}</button>}
      <button type="button" className="block rounded bg-accent-500 px-2 py-1 text-ink-inverse disabled:opacity-40" disabled={!plan.stones.length} onClick={()=>apply(plan.stones,width*source.height/source.width)}>{t('Use dots as editable stones')}</button>
    </>}
  </details>}
 </div>;
}
