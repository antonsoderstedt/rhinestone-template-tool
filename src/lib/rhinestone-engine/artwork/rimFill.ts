import type { Point, Stone } from '../types';
import type { Recipe } from '../project/autoProject';
import { minimumHoleGap } from '../quality/artworkQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { extractContours } from './contours';
import type { ArtworkLayers } from './layers';
import { buildRegionField, sampleField, type RegionField } from './regionField';
import { sampler } from './partMap';
import { snap } from './pathRows';
import { spec } from './sizeQuality';

type Grade = { method:string; worstMm:number; endRmsMm:number; ends:number; seamMm:number; score:number };
type Report = { before:Grade; after:Grade; holes:number; fixed:number; attempted:number; valid:number };
type Result = { stones:Stone[]; report?:Report };
type Site = Point & { row:string };
type Probe = Point & { seam:boolean };

// Spatial hash with indices so projected centres can be moved without
// touching the supplied project. No other component may supply a rim.
function index(points:Point[], cell:number) {
  const buckets=new Map<number,number[]>();
  const key=(x:number,y:number)=>x+65537*y;
  function add(i:number) {
    const p=points[i]!,k=key(Math.floor(p.x/cell),Math.floor(p.y/cell));
    const a=buckets.get(k);
    if(a)a.push(i);else buckets.set(k,[i]);
  }
  for(let i=0;i<points.length;i++)add(i);
  function near(p:Point,visit:(i:number,d2:number)=>void) {
    const x=Math.floor(p.x/cell),y=Math.floor(p.y/cell);
    for(let j=y-1;j<=y+1;j++)for(let k=x-1;k<=x+1;k++) {
      const bucket=buckets.get(key(k,j));
      if(bucket)for(const i of bucket) {
        const q=points[i]!;
        visit(i,(q.x-p.x)**2+(q.y-p.y)**2);
      }
    }
  }
  function nearest(p:Point) {
    let best=cell*cell;
    near(p,(_,d)=>{if(d<best)best=d;});
    return best;
  }
  return {near,nearest,add};
}

function probes(f:RegionField,pitch:number) {
  const list:Probe[]=[];
  const stride=Math.max(1,Math.round(pitch/(4.5*f.cell)));
  for(let r=1;r<f.rows;r+=stride)for(let c=1;c<f.cols;c+=stride) {
    const d=f.sdf[r*f.cols+c]!;
    if(d>.15*pitch)list.push({x:f.originX+(c+.5)*f.cell,y:f.originY+(r+.5)*f.cell,
      seam:d>.65*pitch&&d<1.6*pitch});
  }
  return list;
}

// A fill endpoint is a free site meeting the frozen outline or the perimeter of
// an opening. Measure its residual spacing to that row regardless of lattice angle.
function assess(points:Point[], fixed:number, samples:Probe[], pitch:number, method:string):Grade {
  const sites=index(points,1.8*pitch),core=index(points.slice(fixed),1.8*pitch);
  let worst=0,seam=0,error=0,tail=0,ends=0,spacing=0;
  for(const p of samples) {
    const d=sites.nearest(p);
    worst=Math.max(worst,d);
    if(p.seam)seam=Math.max(seam,d);
    error+=d;
    tail+=Math.max(0,d/(pitch*pitch)-.38)**2;
  }
  for(let i=0;i<fixed;i++) {
    // Bound the penalty on narrow tips that cannot support a second row.
    const d=Math.sqrt(core.nearest(points[i]!));
    spacing+=(d-pitch)**2;ends++;
  }
  const endRmsMm=Math.sqrt(spacing/Math.max(1,ends)),worstMm=Math.sqrt(worst),seamMm=Math.sqrt(seam);
  const score=(error/(pitch*pitch)+6*tail)/samples.length+
    (.09*worstMm+.04*seamMm+.14*endRmsMm)/pitch;
  return {method,worstMm,seamMm,endRmsMm,ends,score};
}

// Weighted Voronoi centroids pull only the free rows into uncovered strips.
// Projection against all neighbours keeps motion bounded. The final exact
// spacing check after snapping is mandatory, even if projection converges.
function settle(points:Site[],fixed:number,samples:Probe[],pitch:number,floor:number) {
  const limit=floor+.003;
  const origins=points.map(p=>({...p}));
  for(let pass=0;pass<8;pass++) {
    const sites=index(points,1.8*pitch);
    const misses=new Float64Array(points.length);
    const mass=new Float64Array(points.length),dx=new Float64Array(points.length),dy=new Float64Array(points.length);
    for(const p of samples) {
      let best=(1.8*pitch)**2,owner=-1;
      sites.near(p,(i,d)=>{if(d<best){best=d;owner=i;}});
      if(owner<fixed) continue;
      misses[owner]=Math.max(misses[owner]!,best);
      const weight=.25+Math.min(4,4*best/(pitch*pitch));
      const q=points[owner]!;
      mass[owner]+=weight;
      dx[owner]+=weight*(p.x-q.x);dy[owner]+=weight*(p.y-q.y);
    }
    for(let i=fixed;i<points.length;i++) {
      const a=points[i]!,k=Math.min(.65/Math.max(1,mass[i]!),.15*pitch/(Math.hypot(dx[i]!,dy[i]!)||1));
      // Keep well-covered straight runs straight. Only exposed sites
      // need to migrate. Pull back towards the seed once coverage recovers.
      const move=Math.min(1,Math.max(0,(Math.sqrt(misses[i]!)/pitch-.58)*7));
      const b=origins[i]!,tether=.33*(1-move);
      a.x+=dx[i]!*k*move+tether*(b.x-a.x);
      a.y+=dy[i]!*k*move+tether*(b.y-a.y);
    }
    for(let step=0;step<(pass===7?22:3);step++){
      let hits=0;
      const live=index(points,1.25*pitch);
      for(let i=fixed;i<points.length;i++){
        const a=points[i]!;
        live.near(a,(j,d2)=>{
          if(j>=i||d2>=limit*limit||!d2)return;
          const b=points[j]!,d=Math.sqrt(d2);
          const k=(limit/d-1)*(j<fixed?1:.5),x=(a.x-b.x)*k,y=(a.y-b.y)*k;
          a.x+=x;a.y+=y;
          if(j>=fixed){b.x-=x;b.y-=y;}
          hits++;
        });
      }
      if(!hits)break;
    }
  }
}

/** Replan a single, uniform filled component. Every trial spends exactly
 * the original number of stones and keeps the original rims and locks. */
export function rimFill(art:ArtworkLayers, recipe:Recipe, stones:Stone[]):Result {
  const keep={stones};
  const paint=art.layers.filter(l=>l.role==='stones'),layer=paint[0];
  const seed=stones[0];
  if(!seed||!layer||paint.length!==1||stones.length<12||stones.length>2400||
    layer.mask.data.length>2_500_000||stones.some(s=>s.stoneSize!==seed.stoneSize||
    s.holeDiameterMm!==seed.holeDiameterMm||s.metadata?.partId!==seed.metadata?.partId||
    s.metadata?.layerColour!==layer.colour||s.metadata?.stoneColour!==seed.metadata?.stoneColour||
    s.metadata?.protectedPair||s.metadata?.rowId||s.metadata?.hybridSource))return keep;
  const stock=spec(seed.stoneSize,recipe.profile);
  const bridge=getMinimumEdgeSpacingMm(recipe.profile);
  const floor=seed.holeDiameterMm+bridge;
  const pitch=Math.max(floor+.005,stock.pitchMm*(recipe.design==='elegant'?1.16:recipe.design==='coverage'?.95:1));
  if((layer.mask.cols*layer.mask.rows*layer.mask.cell**2)/(pitch*pitch)>12000)return keep;
  if(!Number.isFinite(pitch)||!Number.isFinite(layer.mask.cell)||layer.mask.cell<=0||!(floor>0)||minimumHoleGap(stones)<bridge)return keep;
  const field=buildRegionField(layer.mask);
  const depth=(p:Point)=>sampleField(field,p.x,p.y);
  const anchors:Stone[]=[],free:Stone[]=[];
  for(const s of stones) {
    const role=s.metadata?.compositionRole;
    (s.metadata?.locked||role&&role!=='fill'||depth(s.center)<.82*pitch?anchors:free).push(s);
  }
  if(free.length<5||anchors.length<4)return keep;
  const samples=probes(field,pitch);
  if(!samples.length||samples.length>60000)return keep;
  // Exclude sub-cell islands at rasterized tips from the loop count.
  // The distance guard still uses the entire unmodified mask.
  const boundary=extractContours(field,0).filter(loop=>loop.length>4*field.cell);
  const holes=boundary.filter(l=>l.points.reduce((area,p,i,a)=>{
    const q=a[(i+1)%a.length]!;
    return area+p.x*q.y-p.y*q.x;
  },0)>0).length;
  if(boundary.length-holes!==1)return keep;
  const fixed=anchors.length;
  const base=anchors.map(s=>({...s.center,row:'edge'}));
  const original=base.concat(free.map(s=>({...s.center,row:'source'})));
  const before=assess(original,fixed,samples,pitch,'original');
  // The nearest-neighbour statistics are valid within the search radius.
  // Leave very sparse or unresolved components to the source planner.
  if(before.worstMm>=1.8*pitch)return keep;
  const report:Report={before,after:before,holes,fixed,attempted:0,valid:0};
  let winner=stones;
  const minDepth=.82*pitch;
  function attempt(method:string,points:Site[]) {
    report.attempted++;
    if(points.length!==stones.length)return;
    settle(points,fixed,samples,pitch,floor);
    const inside=points.slice(fixed).map(p=>({...snap(p),row:p.row}));
    if(inside.some(p=>depth(p)<minDepth||!Number.isFinite(p.x+p.y)))return;
    const trial=anchors.concat(inside.map(({row,...center},i)=>{
      const s=free[i]!;
      return {...s,center,metadata:{...s.metadata,layout:'rim-'+method,
        rowId:String(s.metadata?.partId??'1')+'-rim-'+(row==='source'?s.id:row)}};
    }));
    if(minimumHoleGap(trial)<bridge)return;
    report.valid++;
    const grade=assess(trial.map(s=>s.center),fixed,samples,pitch,method);
    if(grade.worstMm<=before.worstMm && grade.seamMm<=before.seamMm+.015 &&
       grade.endRmsMm<=before.endRmsMm+.025*pitch && grade.score<report.after.score-1e-5){
      winner=trial;report.after=grade;
    }
  }
  attempt('redistribute',original);
  const w=field.cols*field.cell,h=field.rows*field.cell;
  const cx=field.originX+w/2,cy=field.originY+h/2;
  const rings=[1.36,2.32].map(level=>extractContours(field,level*pitch)
    .filter(loop=>loop.length>2*pitch).map(loop=>sampler([...loop.points,loop.points[0]!])));
  // Two phases per family. Reserve one or two offset loops before
  // filling the core, or align a lattice with a horizontal or slanted side.
  for(const bands of [0,1,2,-1])for(const phase of [0,.5]){
    const points=base.slice(),map=index(points,1.7*pitch);
    function add(p:Point,row:string,min:number) {
      if(points.length>=stones.length||depth(p)<minDepth||map.nearest(p)<min*min)return;
      map.add(points.push({...p,row})-1);
    }
    for(let j=0;j<bands;j++) for(const [k,ring] of rings[j]!.entries()){
      const n=Math.round(ring.length/pitch);
      for(let i=0;i<n;i++)add(ring.at((i+phase)*ring.length/n),'band-'+j+'-'+k,.91*floor);
    }
    const grid:Site[]=[];
    const dx=bands<0?pitch*Math.SQRT2:pitch;
    const step=bands<0?pitch/Math.SQRT2:pitch*Math.sqrt(.75);
    for(let j=-Math.ceil(h/(2*step));j<=h/(2*step);j++) {
      const y=cy+(j+phase)*step;
      // A rotated square lattice aligns its diagonals with slanted sides.
      for(let i=-Math.ceil(w/(2*dx));i<=w/(2*dx);i++) {
        const x=cx+(i+(j%2?.5:0))*dx;
        const p={x,y,row:'lane-'+j};
        if(depth(p)>=minDepth)grid.push(p);
      }
    }
    // Place coherent core rows first. Competing endpoints are inserted
    // by clearance, using the identical sample grid for every variant.
    const ranked=grid.map(p=>({p,d:map.nearest(p)})).sort((a,b)=>b.d-a.d);
    for(const {p} of ranked)add(p,p.row,.91*floor);
    if(points.length<stones.length){
      const sites=samples.filter(p=>depth(p)>=minDepth).map(p=>({p,d:map.nearest(p)}))
        .filter(a=>a.d>(.76*floor)**2).sort((a,b)=>b.d-a.d);
      for(const {p} of sites)add(p,'end-'+points.length,.76*floor);
    }
    attempt(bands<0?'diagonal-'+phase:'bands-'+bands+'-'+phase,points);
  }
  return {stones:winner,report};
}
