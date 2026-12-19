import type { Point, Stone } from '../types';
import type { Recipe } from '../project/autoProject';
import type { ArtworkLayers } from './layers';
import { hybridRegions } from './hybridRows';
import { sampleField } from './regionField';
import { spec, type Spec } from './sizeQuality';
import { dist, sampler, unit, move } from './partMap';
import { snap } from './pathRows';
import { rowJunction } from './rowJunction';
import { uploadGuides, type Guide } from './uploadGuides';
import { minimumHoleGap } from '../quality/artworkQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';

type Region=ReturnType<typeof hybridRegions>[number];
type Probe=Point & {row:number; region:Region; before:number; closed:boolean; support:number[]};
type Repair=Point & {kind:'add'|'redistribute'|'combine'|'junction';localGapMm:number};
type Trial={stones:Stone[]; repair:Repair; gain:number};
const nearest=(p:Point,points:Point[])=>{
  let best=Infinity;
  for(const q of points)best=Math.min(best,(p.x-q.x)**2+(p.y-q.y)**2);
  return Math.sqrt(best);
};
const inside=({part:{field}}:Region,p:Point)=>sampleField(field,p.x,p.y)>0;
const fixed=(s:Stone)=>s.metadata?.locked||s.metadata?.protectedPair||s.metadata?.hybridSource==='ink';

// Sample along each authored run separately. Distinct stroke ends never imply
// a missing segment. A stone on a different component cannot hide a break.
function probes(guides:Guide[], regions:Region[], stones:Stone[], pitch:number) {
  const traces:Probe[]=[];
  const owners=regions.map(region=>({region,indices:stones.flatMap((s,i)=>inside(region,s.center)?[i]:[])}));
  let row=0, budget=0;
  for(const guide of guides)for(const line of guide.lines){
    const {at,length}=sampler(line.closed?[...line.points,line.points[0]!]:line.points);
    if(length<.7*pitch)continue;
    const steps=Math.ceil(24*length/pitch);
    budget+=(steps+1)*(stones.length+owners.length);
    if(budget>9000000||steps>60000)return [];
    row++;
    const path=Array.from({length:steps+1},(_,i)=>at(i*length/steps));
    // The nearest stone on a parallel strand can be on the same connected
    // component. Admit support close to this run or at a shared end only.
    const supports=new Map<Region,number[]>();
    for(let i=0;i<=steps;i++){
      const p=path[i]!;
      const owner=owners.find(r=>inside(r.region,p));
      if(!owner?.indices.length)continue;
      const region=owner.region;
      let support=supports.get(region);
      if(!support){
        support=owner.indices.filter(k=>{
          const centre=stones[k]!.center;
          return nearest(centre,path)<.36*pitch||(!line.closed&&
            Math.min(dist(centre,path[0]!),dist(centre,path[steps]!))<.72*pitch);
        });
        supports.set(region,support);
      }
      if(!support.length)continue;
      const before=nearest(p,support.map(k=>stones[k]!.center));
      traces.push({x:p.x,y:p.y,region,row,before,closed:!!line.closed,support});
    }
  }
  return traces;
}

// Project apart only the movable subset. This is a proposal generator, not
// a clearance guarantee. Every result is measured again after snapping.
function relax(points:Point[], mobile:number[], zone:number[], inserted:number, pitch:number, minimum:number) {
  const active=new Set(mobile);
  const links:Array<[number,number]>=[];
  for(const i of mobile)for(const j of zone)
    if((!active.has(j)||j>i)&&dist(points[i]!,points[j]!)<1.6*pitch)links.push([i,j]);
  for(let pass=0;pass<70;pass++){
    let worst=0;
    for(const [i,j] of links){
      const a=points[i]!,b=points[j]!,d=dist(a,b);
      if(!d||d>=minimum)continue;
      const scale=(minimum-d)/d, dx=(a.x-b.x)*scale,dy=(a.y-b.y)*scale;
      const weight=!active.has(j)?1:j===inserted?.87:.5;
      a.x+=dx*weight; a.y+=dy*weight; b.x-=dx*(1-weight); b.y-=dy*(1-weight);
      worst=Math.max(worst,minimum-d);
    }
    if(worst<.000001)break;
  }
}

function patch(seed:Probe, traces:Probe[], stock:Spec, base:Stone[]):Trial|undefined {
  const pitch=stock.pitchMm, minimum=stock.minCentreDistanceMm;
  const {region}=seed;
  const fits=(p:Point)=>inside(region,p)&&region.part.holes.every(h=>dist(p,h)>=h.radius+stock.visible/2);
  const zone=base.flatMap((s,i)=>dist(s.center,seed)<3.7*pitch?[i]:[]);
  const owned=zone.filter(i=>inside(region,base[i]!.center));
  const close=owned.filter(i=>dist(base[i]!.center,seed)<1.32*pitch)
    .sort((i,j)=>dist(base[i]!.center,seed)-dist(base[j]!.center,seed));
  if(close.length<2||zone.length>80||!fits(seed))return;
  const movable=owned.filter(i=>!fixed(base[i]!)&&dist(base[i]!.center,seed)<2.5*pitch&&fits(base[i]!.center));
  const samples=traces.filter(p=>p.region===region&&dist(p,seed)<4.4*pitch);
  const loss=(d:number)=>Math.max(0,d/pitch-.59)**2;
  const original=base.map(s=>s.center);
  const byRun=new Map<number,Probe[]>();
  for(const sample of samples){
    const row=byRun.get(sample.row)??[];
    row.push(sample); byRun.set(sample.row,row);
  }
  let best:Trial|undefined;
  function consider(add:Point|undefined, adjust:boolean, shift=0) {
    const points=original.slice(), active=adjust?[...movable]:[], neighbours=[...zone];
    const inserted=add?base.length:-1;
    for(const i of active){
      const p=original[i]!;
      points[i]=shift&&close.slice(0,2).includes(i)?move(p,unit(p,seed),shift*pitch):{...p};
    }
    // Border points must remain immutable even inside the relaxation routine.
    for(const i of zone) if(!active.includes(i)) points[i]={...original[i]!};
    if(add){points.push({x:add.x,y:add.y}); active.push(inserted); neighbours.push(inserted);}
    if(!active.length)return;
    if(adjust)relax(points,active,neighbours,inserted,pitch,minimum+.006);
    let cost=0, localGapMm=Infinity;
    const changed:number[]=[];
    for(const i of active)points[i]=snap(points[i]!);
    for(const i of active){
      const p=points[i]!,d=dist(p,i===inserted?seed:original[i]!);
      if(i!==inserted&&d<1e-8)continue;
      if(d>(i===inserted?.27:.30)*pitch||!fits(p))return;
      if(i!==inserted){
        if(!inside(region,move(original[i]!,unit(original[i]!,p),d/2)))return;
        cost+=.24*(d/pitch)**2;
      }
      changed.push(i);
      for(let j=0;j<points.length;j++)if(i!==j){
        const distance=dist(p,points[j]!);
        if(distance<minimum+.002)return;
        localGapMm=Math.min(localGapMm,distance-stock.holeDiameterMm);
      }
    }
    if(!changed.length)return;
    let gain=-cost;
    for(const [row,run] of byRun){
      const candidates=run[0]!.support.map(i=>points[i]!);
      if(add&&nearest(points[inserted]!,run)<.36*pitch)candidates.push(points[inserted]!);
      if(row===seed.row&&nearest(seed,candidates)>seed.before-.04*pitch)return;
      let delta=0;
      for(const p of run){
        const after=nearest(p,candidates);
        if(after>Math.max(.70*pitch,p.before+.003))return;
        delta+=loss(p.before)-loss(after);
      }
      if(delta<-.001)return;
      gain+=delta;
    }
    if(gain<.03||gain<=(best?.gain??0))return;
    const stones=base.slice();
    for(const i of changed){
      const source=base[i===inserted?close[0]!:i]!;
      if(i===inserted){
        const id='row-repair-'+i;
        if(base.some(s=>s.id===id))return;
        const metadata:NonNullable<Stone['metadata']>={...source.metadata,protectedSource:'row-repair'};
        delete metadata.locked;
        stones.push({...source,id,center:points[i]!,metadata});
      }else stones[i]={...source,center:points[i]!};
    }
    const kind=!add?'redistribute':changed.length===1?'add':'combine';
    const {x,y}=add?points[inserted]!:seed;
    best={stones,gain,repair:{kind,x,y,localGapMm}};
  }
  // Score an undisturbed insertion, a fixed-count repair and a combined
  // repair on the same local trace, including nearby branches.
  consider(seed,false);
  for(const shift of [.10,.20,.28])consider(undefined,true,shift);
  for(const [dx,dy] of [[0,0],[.12,0],[-.12,0],[0,.12],[0,-.12]])
    consider({x:seed.x+dx!*pitch,y:seed.y+dy!*pitch},true);
  return best;
}

export function repairRows(art:ArtworkLayers, recipe:Recipe, original:Stone[], regions=hybridRegions(art,recipe)) {
  const gap=getMinimumEdgeSpacingMm(recipe.profile);
  const unchanged={stones:original,repairs:[] as Repair[],globalGapMm:minimumHoleGap(original)};
  const first=original[0];
  if(!first||!regions.length||original.length>2000||unchanged.globalGapMm<gap||
    art.layers.filter(l=>l.role==='stones').length!==1)return unchanged;
  const stock=spec(first.stoneSize,recipe.profile);
  if(original.some(s=>s.stoneSize!==stock.id||s.holeDiameterMm!==stock.holeDiameterMm||
    s.metadata?.stoneColour!==first.metadata?.stoneColour||s.metadata?.protectedPair))return unchanged;
  const guides=uploadGuides(art,recipe);
  const joint=rowJunction(guides,original,stock);
  if(joint){
    const globalGapMm=minimumHoleGap(joint.stones);
    if(globalGapMm<gap||joint.stones.some(s=>!regions.some(r=>inside(r,s.center))))return unchanged;
    if(joint.stones.length===original.length&&joint.stones.every(s=>original.some(t=>dist(t.center,s.center)<1e-6)))return unchanged;
    return {stones:joint.stones,repairs:[{...joint.centre,kind:'junction' as const,localGapMm:globalGapMm}],globalGapMm};
  }
  if(!guides.some(g=>g.lines.some(l=>!l.closed)))return unchanged;
  const pitch=stock.pitchMm;
  const samples=probes(guides,regions,original,pitch);
  const peaks=samples.filter(p=>!p.closed&&p.before>.72*pitch&&p.before<=1.30*pitch).sort((a,b)=>b.before-a.before);
  const seeds:Probe[]=[];
  for(const p of peaks){
    if(seeds.every(q=>dist(p,q)>.37*pitch))seeds.push(p);
    if(seeds.length===16)break;
  }
  const repairs:Repair[]=[];
  let stones=original;
  for(const seed of seeds){
    if(repairs.some(p=>dist(p,seed)<8*pitch))continue;
    const trial=patch(seed,samples,stock,stones);
    if(!trial)continue;
    stones=trial.stones; repairs.push(trial.repair);
    if(repairs.length===4)break;
  }
  if(!repairs.length)return unchanged;
  const globalGapMm=minimumHoleGap(stones);
  return globalGapMm>=gap?{stones,repairs,globalGapMm}:unchanged;
}
