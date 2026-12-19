import type {RasterImage} from './rasterLayers';
import type {Stone,StoneSizeId,Point} from '../types';
import {spec} from './sizeQuality';
import {getMinimumEdgeSpacingMm} from '../profiles/materialProfiles';

// Measure before downsampling. Bound the queue and reject ambiguous multi-object artwork.
export function detectDots({rgba,widthPx:w,heightPx:h}:RasterImage){
 const points:Point[]=[];
 const empty={points,width:w,height:h,rejected:0};
 if(w*h>24000000 || rgba.length!==4*w*h) return {...empty,rejected:1};
 const ink=new Uint8Array(w*h),queue=new Int32Array(Math.min(w*h,65536));
 const transparent=rgba[3]!<128;
 const dark=rgba[0]!+rgba[1]!+rgba[2]!<384;
 for(let i=0;i<ink.length;i++){
   const k=i*4,alpha=rgba[k+3]!;
   if(alpha<32)continue;
   const shade=(rgba[k]!+rgba[k+1]!+rgba[k+2]!)/3;
   ink[i]=transparent?alpha:Math.round(alpha*(dark?shade:255-shade)/255);
 }
 let rejected=0;
 for(let i=0;i<ink.length;i++){
   if(ink[i]!<64)continue;
   let end=0, mass=0,x=0,y=0,left=w,right=0,top=h,bottom=0;
   // Consume each pixel weight at enqueue time so it cannot be counted twice.
   function push(k:number){
     const weight=ink[k]!;
     if(weight<64)return;
     ink[k]=0;queue[end++]=k;
     const u=k%w,v=Math.floor(k/w);
     mass+=weight;x+=(u+.5)*weight;y+=(v+.5)*weight;
     left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
   }
   push(i);
   for(let j=0;j<end;j++){
     const k=queue[j]!;
     if(k%w)push(k-1);
     if(k%w!==w-1)push(k+1);
     if(k>=w)push(k-w);
     if(k+w<w*h)push(k+w);
     if(end>queue.length || points.length>10000)return {...empty,points:[],rejected:1};
   }
   const a=right-left+1,b=bottom-top+1,fill=mass/(255*a*b);
   if(a<3||b<3||Math.max(a/b,b/a)>1.45||fill<.46||fill>.96){rejected++;continue;}
   points.push({x:x/mass,y:y/mass});
 }
 return {...empty,rejected};
}

export type DotSource=ReturnType<typeof detectDots>;
function ring(points:Point[]){
 if(points.length<6)return;
 const x=points.reduce((s,p)=>s+p.x,0)/points.length,y=points.reduce((s,p)=>s+p.y,0)/points.length;
 const r=points.reduce((s,p)=>s+Math.hypot(p.x-x,p.y-y),0)/points.length;
 const ordered=[...points].sort((a,b)=>Math.atan2(a.y-y,a.x-x)-Math.atan2(b.y-y,b.x-x));
 const angles=ordered.map((p,i)=>Math.atan2(p.y-y,p.x-x)-2*Math.PI*i/points.length);
 const phase=angles.reduce((s,a)=>s+a,0)/angles.length;
 const fit=ordered.map((_,i)=>({x:x+r*Math.cos(phase+2*Math.PI*i/points.length),y:y+r*Math.sin(phase+2*Math.PI*i/points.length)}));
 return fit.every((p,i)=>Math.hypot(p.x-ordered[i]!.x,p.y-ordered[i]!.y)<.45)?fit:undefined;
}

export function pointPlan(source:DotSource,width:number,stoneSize:StoneSizeId,diameter=spec(stoneSize).holeDiameterMm,align=false){
 const aligned=ring(source.points);
 const points=(align && aligned)||source.points;
 const sorted=[...points].sort((a,b)=>a.x-b.x);
 let nearest=Infinity;
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){
  const dx=sorted[j]!.x-sorted[i]!.x;
  if(dx>=nearest)break;
  nearest=Math.min(nearest,Math.hypot(dx,sorted[j]!.y-sorted[i]!.y));
 }
 const minWidth=Math.ceil(100*source.width*(diameter+getMinimumEdgeSpacingMm())/nearest)/100;
 const stones:Stone[]=width>=minWidth && width>0 && width<=1000 && !source.rejected?points.map((p,i)=>({
   id:'source-dot-'+i,stoneSize,holeDiameterMm:diameter,
   center:{x:10+p.x*width/source.width,y:10+p.y*width/source.width},
   metadata:{sourcePoint:true},
 })):[];
 return {stones,minWidth,canAlign:!!aligned};
}
