import type { Stone } from '../types';
import type { Recipe } from '../project/autoProject';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';
import { buildRegionField, emptyMask, sampleField } from './regionField';
import type { ArtworkLayers } from './layers';
import { spec } from './sizeQuality';
import { usesStock } from './stockPolicy';

type Strategy='meet'|'dominant'|'contour'|'original';
type Candidate={stones:Stone[]; strategy:Strategy; error:number};
type Plans=Partial<Record<Strategy|'best', Candidate>>;
const paint=(s:Stone)=>String(s.metadata?.layerColour);
const fixed=(s:Stone)=>!!(s.metadata?.locked||s.metadata?.protectedPair||s.metadata?.hybridSource);
export const activePaint=(art:ArtworkLayers)=>art.layers.filter(l=>l.role==='stones'&&l.areaMm2>0);
export function allColours(art:ArtworkLayers,stones:Stone[]){
  const seen=new Set(stones.map(paint));
  return activePaint(art).every(l=>seen.has(l.colour));
}

/** The fields share a physical frame. The first strategy continues a staggered row
 * across a join. The second solves the broadest paint first. A supplied contour
 * is immutable and takes precedence over both fields. No candidate can lose a lock. */
export function jointColours(art:ArtworkLayers,recipe:Recipe,base:Stone[],contour:Stone[]=[]):Plans{
  const layers=activePaint(art).sort((a,b)=>b.areaMm2-a.areaMm2);
  const {cols,rows,originX,originY,cell}=art.grid;
  const plans:Plans={};
  if(layers.length<2||layers.length*cols*rows>6_000_000||layers.some(({mask:m})=>
    m.cols!==cols||m.rows!==rows||m.cell!==cell||m.originX!==originX||m.originY!==originY||m.data.length!==cols*rows))return plans;
  const gap=getMinimumEdgeSpacingMm(recipe.profile);
  const size=spec(recipe.pair[recipe.mode==='small'?0:1],recipe.profile);
  const step=Math.max(size.minCentreDistanceMm+.008,size.pitchMm*(recipe.design==='elegant'?1.21:recipe.design==='coverage'?.95:1));
  const spanX=cols*cell,spanY=rows*cell;
  if(spanX*spanY/step**2>12000||base.length+contour.length>16000)return plans;
  const whole=emptyMask(art.grid);
  const fields=layers.map(l=>{
    for(let i=0;i<whole.data.length;i++) if(l.mask.data[i])whole.data[i]=1;
    return buildRegionField(l.mask);
  });
  const silhouette=buildRegionField(whole);
  const strokes=new Set(layers.filter(l=>art.placedShapes?.some(s=>s.stroke===l.colour)&&
    !art.placedShapes.some(s=>s.fill===l.colour)).map(l=>l.colour));
  const fixedStones=[...base.filter(s=>fixed(s)||strokes.has(paint(s))),...contour];
  const colours=new Set(layers.map(l=>l.colour));
  if(fixedStones.some(s=>!colours.has(paint(s))||!Number.isFinite(s.center.x+s.center.y)||
    sampleField(silhouette,s.center.x,s.center.y)<=0)||minimumHoleGap(fixedStones)<gap||
    new Set(fixedStones.map(s=>s.id)).size!==fixedStones.length)return plans;
  const complete=new Set(contour.map(paint));
  // An authored or locked stroke must not acquire a second parallel line.
  for(const [j,l] of layers.entries()){
    if(!fixedStones.some(s=>paint(s)===l.colour))continue;
    let deep=0;
    for(const d of fields[j]!.sdf)if(d>=step*.7)deep++;
    if(strokes.has(l.colour)||deep*cell**2<.04*l.areaMm2)complete.add(l.colour);
  }
  const stride=Math.max(1,Math.floor(step/(3*cell)));
  const samples=fields.map(f=>{
    const list:{x:number;y:number;weight:number}[]=[];
    for(let r=1;r<rows;r+=stride)for(let c=1;c<cols;c+=stride){
      const k=r*cols+c;
      if(f.mask[k])list.push({x:originX+(c+.5)*cell,y:originY+(r+.5)*cell,
        weight:f.sdf[k]!<step*.6&&silhouette.sdf[k]!>step?1.7:1});
    }
    return list;
  });
  // A local bucket spans three pitches including the largest collision radius.
  const side=Math.max(step*2.2,spec(recipe.pair[1],recipe.profile).pitchMm);
  const key=(a:number,b:number)=>a*65536+b;
  function index(stones:Stone[]){
    const bins=new Map<number,Stone[]>();
    function add(s:Stone){
      const k=key(Math.floor(s.center.x/side),Math.floor(s.center.y/side));
      const bin=bins.get(k);
      if(bin)bin.push(s);else bins.set(k,[s]);
    }
    stones.forEach(add);
    function nearest(x:number,y:number,colour?:string){
      const a=Math.floor(x/side),b=Math.floor(y/side);
      let d=side;
      for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
        const items=bins.get(key(i,j));
        if(items)for(const s of items){
          if(colour&&paint(s)!==colour)continue;
          const distance=Math.hypot(s.center.x-x,s.center.y-y);
          d=Math.min(d,colour?distance:distance-(s.holeDiameterMm+size.holeDiameterMm)/2-gap);
        }
      }
      return d;
    }
    return {add,nearest};
  }
  function consider(stones:Stone[],strategy:Strategy){
    if(!usesStock(recipe,stones)||!allColours(art,stones)||minimumHoleGap(stones)<gap)return;
    const {nearest}=index(stones);
    let loss=0,total=0;
    for(const [j,list] of samples.entries()){
      const colour=layers[j]!.colour;
      for(const p of list){
        const dist=nearest(p.x,p.y,colour)/step;
        loss+=p.weight*(dist**2+3*Math.max(0,dist-.85)**2);
        total+=p.weight;
      }
    }
    const error=loss/Math.max(1,total);
    if(!plans[strategy]||plans[strategy]!.error>error)plans[strategy]={stones,strategy,error};
  }
  if(!contour.length)consider(base,'original');
  const radius=size.visible/2;
  for(const dominant of [false,true])for(const vertical of [false,true])for(const phase of [0,.5]){
    const stones=fixedStones.slice();
    const {add,nearest}=index(stones);
    const across=vertical?spanY:spanX,down=vertical?spanX:spanY;
    const dy=step*Math.sqrt(3)/2;
    const first=down/2-Math.floor(down/(2*dy))*dy+phase*dy;
    const batches=dominant?layers.map((_,j)=>[j]):[layers.map((_,j)=>j)];
    for(const batch of batches)for(let r=-1;first+r*dy<down;r++){
      const v=first+r*dy;
      if(v<0)continue;
      // Find intervals before choosing their counts. Shift an entire run to
      // share the residual space instead of deleting its conflicting end.
      const offset=across/2%step+Math.abs(r%2)*step/2;
      const delta=step/8;
      let start=-1;
      function at(u:number){
        const x=originX+(vertical?v:u), y=originY+(vertical?u:v);
        if(sampleField(silhouette,x,y)<radius+cell*.5)return;
        const j=batch.find(i=>!complete.has(layers[i]!.colour)&&sampleField(fields[i]!,x,y)>=radius*.65);
        if(j===undefined||nearest(x,y)<.002)return;
        return {x,y,j};
      }
      for(let k=0;k<=Math.ceil(across/delta);k++){
        const u=k*delta;
        if(u<across&&at(u)){if(start<0)start=u;continue;}
        if(start<0)continue;
        const end=u-delta;
        const count=1+Math.floor((end-start)/step+1e-8);
        const mid=(end+start-(count-1)*step)/2;
        const aligned=offset+Math.round((mid-offset)/step)*step;
        const x0=dominant?mid:Math.min(end-(count-1)*step,Math.max(start,aligned));
        for(let i=0;i<count;i++){
          const p=at(x0+i*step);
          if(!p)continue;
          const colour=layers[p.j]!.colour;
          const stone:Stone={id:'paint-'+stones.length,center:{x:p.x,y:p.y},stoneSize:size.id,holeDiameterMm:size.holeDiameterMm,
            metadata:{layerColour:colour,stoneColour:colour,partId:'field-'+p.j,rowId:'field-'+p.j+'-'+r,
              protectedSource:'colour',placement:'joint'}};
          stones.push(stone);add(stone);
        }
        start=-1;
      }
    }
    if(new Set(stones.map(s=>s.id)).size===stones.length)
      consider(stones,contour.length?'contour':dominant?'dominant':'meet');
  }
  const sorted=Object.values(plans).sort((a,b)=>a.error-b.error);
  const best=sorted[0];
  if(best)plans.best=plans.original&&best.error>=plans.original.error*.97?plans.original:best;
  return plans;
}
