import {localContrast,filterSpecks} from '@/src/lib/rhinestone-engine/studio3/fontMatching';
import { inspectSheet, inferRows } from '@/src/lib/rhinestone-engine/studio3/fontAnalysis';
import type {Picture} from '../ideas/pictures';
import type {Point} from '../project';

export async function rawSheet(picture:Picture){
  if(!picture.file)throw Error('Läs in bilden igen.');
  const bitmap=await createImageBitmap(picture.file);
  const canvas=document.createElement('canvas');
  try{
    const scale=Math.min(1,3600/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Kan inte läsa bilden.');
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    return {pixels,preview:canvas.toDataURL()};
  }finally{bitmap.close();}
}

export function scanSheet(picture:Picture,raw:Awaited<ReturnType<typeof rawSheet>>,threshold:number,polarity:string,enhance:boolean,filter:boolean){
  const {width:w,height:h,data}=raw.pixels;
  const {dots:all,diameter,light}=inspectSheet(enhance?localContrast(data,w,h):data,w,h,threshold,polarity);
  const dots=filter?filterSpecks(all,diameter):all;
  if(!dots.length||dots.length>12000)throw Error('Välj en annan tröskel eller beskär bilden.');
  const candidates=dots.map(p=>({...p,rgb:(light?[255,255,255]:[0,0,0]) as [number,number,number]}));
  const result:Picture={...picture,preview:raw.preview,scan:{widthPx:w,heightPx:h,candidates,pattern:null,reason:null}};
  return {result,diameter,filtered:all.length-dots.length,rows:inferRows(dots,diameter)};
}

// Compare normalized ink occupancy. Alphabetical order is only a proposal.
function signature(points:Point[],d:number){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x+d,h=Math.max(...ys)-y+d;
  const mask=new Float32Array(16*20);
  for(const p of points){
    const u=16*(p.x-x+d/2)/w,v=20*(p.y-y+d/2)/h;
    for(let i=Math.max(0,Math.floor(u-8*d/w));i<Math.min(16,Math.ceil(u+8*d/w));i++)
      for(let j=Math.max(0,Math.floor(v-10*d/h));j<Math.min(20,Math.ceil(v+10*d/h));j++)
        mask[j*16+i]=1;
  }
  return {mask,ratio:w/h};
}
export function recognize(rows:Point[][][],diameter:number){
  const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖabcdefghijklmnopqrstuvwxyzåäö0123456789';
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=80;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Kan inte läsa tecken.');
  const refs=Array.from(chars).map(char=>{
    ctx.clearRect(0,0,80,80);ctx.font='bold 56px Arial';ctx.fillText(char,3,60);
    const data=ctx.getImageData(0,0,80,80).data,ink:Point[]=[];
    for(let i=0;i<6400;i++)if(data[i*4+3]>100)ink.push({x:i%80,y:Math.floor(i/80)});
    return {...signature(ink,1),char};
  });
  const groups=rows.flat();
  if(groups.length>128)throw Error('För många grupper. Justera tröskeln.');
  const guesses=groups.map(group=>{
    const sample=signature(group,diameter);
    return refs.map(ref=>{
      let error=0;
      for(let i=0;i<320;i++)error+=Math.abs(ref.mask[i]-sample.mask[i]);
      return {char:ref.char,score:error/320+.12*Math.abs(Math.log(ref.ratio/sample.ratio))};
    }).sort((a,b)=>a.score-b.score)[0].char;
  });
  let i=0;
  return rows.map(row=>row.map(()=>guesses[i++]).join('')).join('\n');
}
