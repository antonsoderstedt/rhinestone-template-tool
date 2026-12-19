import type { Point, Stone } from '../types';
import type { Guide } from './uploadGuides';
import type { Spec } from './sizeQuality';
import { dist, unit, move } from './partMap';
import { snap } from './pathRows';
import { minimumHoleGap } from '../quality/artworkQuality';

type Segment = { a:Point; b:Point };
const det=(a:Point,b:Point)=>a.x*b.y-a.y*b.x;

// Require a real intersection, not simply two nearby tips. The four rays
// of an X can arrive as two through lines or four individual SVG strokes.
function node(lines:Segment[]){
  const {a,b}=lines[0]!, u=unit(a,b);
  for(const {a:c,b:d} of lines.slice(1)){
    const v=unit(c,d), delta=det(u,v);
    if(Math.abs(delta)<.001) continue;
    const t=det({x:c.x-a.x,y:c.y-a.y},v)/delta;
    const centre=move(a,u,t);
    if(lines.some(l=>dist(l.a,centre)+dist(l.b,centre)>dist(l.a,l.b)+1e-8)) return;
    const tips=lines.flatMap(l=>[l.a,l.b]).filter(p=>dist(p,centre)>1e-6);
    if(tips.length!==3 && tips.length!==4) return;
    return {centre,tips:tips.sort((p,q)=>p.x-q.x||p.y-q.y)};
  }
}

// Fit whole intervals between the joint and each arm's tip. On a short
// branch consider ending a little early instead of stretching a single step.
// An arm shorter than the physical minimum is represented by the joint alone.
function arm(centre:Point,tip:Point,stock:Spec) {
  const d=dist(centre,tip), axis=unit(centre,tip);
  const pitch=stock.pitchMm, minimum=stock.minCentreDistanceMm+.003;
  const maxSteps=Math.floor(d/minimum);
  if(!maxSteps) return [];
  let loss=Infinity, count=0, step=0;
  const target=Math.min(maxSteps,Math.round(d/pitch));
  for(let n=Math.max(1,target-1);n<=Math.min(maxSteps,target+1);n++){
    for(const stepMm of [d/n,Math.min(d/n,pitch)]){
      const tail=d-n*stepMm;
      if(stepMm<minimum||tail>.48*pitch) continue;
      const penalty=n*(stepMm-pitch)**2+1.5*tail**2;
      if(penalty<loss){loss=penalty; count=n; step=stepMm;}
    }
  }
  return Array.from({length:count},(_,i)=>snap(move(centre,axis,(i+1)*step)));
}

/** A complete, single-junction stroke graph has a canonical anchor plan.
 * Crowded or curved networks instead retain their original curve owners. */
export function rowJunction(guides: Guide[], original: Stone[], stock:Spec){
  const paths=guides.flatMap(g=>g.lines);
  if(guides.some(g=>g.sourcePart||g.field) || paths.some(p=>p.closed||p.points.length>5) ||
    paths.length>4 || original.some(s=>s.metadata?.locked||s.metadata?.protectedPair||s.metadata?.hybridSource==='ink'))return;
  const lines=paths.flatMap(p=>p.points.slice(1).map((b,i)=>({a:p.points[i]!,b}))).filter(l=>dist(l.a,l.b)>.0001);
  if(lines.length<2||lines.length>4)return;
  const joint=node(lines);
  if(!joint)return;
  const {centre,tips}=joint;
  if(tips.some(p=>dist(p,centre)>stock.pitchMm*256))return;
  const points=[snap(centre),...tips.flatMap(tip=>arm(centre,tip,stock))];
  if(points.length+1<original.length||points.some(p=>original.every(s=>dist(s.center,p)>stock.pitchMm))||
      original.some(s=>points.every(p=>dist(s.center,p)>.65*stock.pitchMm)))return;
  const nearest=(p:Point)=>original.reduce((a,b)=>dist(p,a.center)<=dist(p,b.center)?a:b);
  const stones=points.map((center,i)=>({...nearest(center),center,id:'joint-'+i}));
  if(minimumHoleGap(stones)<stock.minCentreDistanceMm-stock.holeDiameterMm)return;
  return {stones,centre};
}
