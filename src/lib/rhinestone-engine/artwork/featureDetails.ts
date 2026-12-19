import type { Point } from '../types/index';
import type { RasterImage } from './rasterLayers';
import type { Region } from './sharedBoundary';
import type { SizeChoice } from './sizeCandidates';
import type { CompositionRole } from './scenePlan';
import { type Part, dist } from './partMap';
import { assess, counts, fits, probes, type Pair } from './sizeQuality';
import { sampleField } from './regionField';
import { snap } from './pathRows';

export const inkNotice = 'Y followed dark outlines in a colour image. Check small details.';

// Only consider a dark outline when it traces a full, coloured, transparent
// illustration. Avoid turning a small dark inscription into the entire design.
export function illustrationInk(image: RasterImage): RasterImage | undefined {
  const { widthPx: w, heightPx: h, rgba } = image;
  if (w*h > 1440000 || w < 8 || h < 8) return;
  const output = new Uint8ClampedArray(rgba.length);
  let ink=0, colour=0, opaque=0, clear=0, partial=0, interior=0;
  let left=w, top=h, right=0, bottom=0;
  for (let i=0; i<w*h; i++) {
    const k=4*i, alpha=rgba[k+3]!;
    if (alpha<32) { clear++; continue; }
    if (alpha<224) partial++;
    if (alpha<128) continue;
    opaque++;
    const hi=Math.max(rgba[k]!,rgba[k+1]!,rgba[k+2]!);
    const lo=Math.min(rgba[k]!,rgba[k+1]!,rgba[k+2]!);
    if (hi-lo>60) colour++;
    if (hi>=105 || hi-lo>=42) continue;
    const x=i%w, y=Math.floor(i/w);
    if (x>.18*w && x<.82*w && y>.18*h && y<.82*h) interior++;
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
    output[k+3]=alpha;
    ink++;
  }
  if (clear<.025*w*h || partial>.12*w*h || !ink || ink<.03*opaque || ink>.32*opaque ||
      colour<.28*opaque || interior<.07*ink || right-left<.72*w || bottom-top<.72*h) return;
  return { widthPx:w, heightPx:h, rgba:output };
}

// The part field has a clear margin. Flood the exterior without crossing
// diagonal cracks. A point in a counter cannot be reached from this margin.
function enclosed(part: Part) {
  const { mask, cols, rows, originX, originY, cell } = part.field;
  const outside=new Uint8Array(mask.length), queue=new Int32Array(mask.length);
  let n=1;
  outside[0]=1;
  for (let i=0; i<n; i++) {
    const k=queue[i]!;
    for (const j of [k-1,k+1,k-cols,k+cols]) {
      if (j<0 || j>=mask.length || outside[j] || mask[j] || Math.abs(j%cols-k%cols)>1) continue;
      outside[j]=1;
      queue[n++]=j;
    }
  }
  return (p: Point) => {
    const x=Math.floor((p.x-originX)/cell), y=Math.floor((p.y-originY)/cell);
    const k=y*cols+x;
    return x>=0 && y>=0 && x<cols && y<rows && !outside[k] && !mask[k];
  };
}

// A divider or an inward-facing stroke has enclosed negative space on
// both sides for most of its length. Ignore the broad cuts at the forks.
export function detailPaths(part: Part) {
  const result=new Set<Part['paths'][number]>();
  if (!part.holes.length || !part.junctions.length || part.field.mask.length>1800000) return result;
  const within=enclosed(part), step=part.field.cell*1.6;
  for (const path of part.paths) {
    let hits=0;
    for (const c of path.slice(1,-1)) {
      const side = (t: number) => within({x:c.x+c.normal.x*t,y:c.y+c.normal.y*t});
      if (side(-c.left-step) && side(c.right+step)) hits++;
    }
    if (hits>=3 && hits>=.64*(path.length-2)) result.add(path);
  }
  return result;
}

type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[]; feature?: string };

// Find similar short marks inside the same enclosing contour. Replace
// both or neither. No part is matched more than once.
export function pairedDetails(regions: Region[], pair: Pair) {
  const matches: [number,number][]=[];
  const compact = regions.flatMap(({part},i) => {
    if (part.paths.length!==1 || part.ends.length!==2 || part.holes.length) return [];
    const [a,b]=part.ends as [Point,Point];
    const length=dist(a,b);
    if (length<.42*pair.small.pitchMm || length>1.3*pair.large.pitchMm ||
        part.peak.area>2.5*pair.large.pitchMm**2 || part.paths[0]!.at(-1)!.s>1.3*length) return [];
    // Thinning can shorten one end. Estimate centre and direction from
    // all painted cells, and leave round dots alone.
    const { mask, cols, cell, originX, originY } = part.field;
    let n=0,x=0,y=0,xx=0,yy=0,xy=0;
    for (let k=0;k<mask.length;k++) if (mask[k]) {
      const u=(k%cols+.5)*cell, v=(Math.floor(k/cols)+.5)*cell;
      x+=u; y+=v; xx+=u*u; yy+=v*v; xy+=u*v; n++;
    }
    xx-=x*x/n; yy-=y*y/n; xy-=x*y/n;
    if (Math.hypot(xx-yy,2*xy)<.24*(xx+yy)) return [];
    const angle=Math.atan2(2*xy,xx-yy)/2;
    return [{i,part,centre:{x:originX+x/n,y:originY+y/n},length,axis:{x:Math.cos(angle),y:Math.sin(angle)}}];
  });
  const marks=new Map(compact.map(m=>[m.i,m]));
  const used=new Set<number>();
  if (compact.length>=2) for (const {part,colour} of regions) {
    if (!part.holes.length || part.field.mask.length>1800000) continue;
    const inside=enclosed(part);
    const group=compact.filter(r=>regions[r.i]!.colour===colour && inside(r.centre));
    if (group.length>8) continue;
    for (const a of group) {
      if (used.has(a.i)) continue;
      const candidates=group.filter(b=>b!==a && !used.has(b.i) &&
        Math.abs(a.centre.y-b.centre.y)<.22*pair.small.pitchMm &&
        Math.abs(a.centre.x-b.centre.x)>1.8*pair.large.pitchMm &&
        Math.abs(a.length-b.length)<.25*Math.max(a.length,b.length) &&
        Math.abs(a.part.peak.area-b.part.peak.area)<.18*Math.max(a.part.peak.area,b.part.peak.area) &&
        Math.abs(a.axis.x*b.axis.x)+Math.abs(a.axis.y*b.axis.y)>.95);
      if (candidates.length!==1) continue;
      const b=candidates[0]!;
      matches.push([a.i,b.i]);
      used.add(a.i); used.add(b.i);
    }
  }
  return (choices: Choice[]) => {
    for (const indices of matches) {
      const [a,b]=indices.map(i=>choices[i]!);
      if (!a || !b || a.method==='locked' || b.method==='locked' ||
          a.dots.length!==1 || b.dots.length!==1 || a.dots[0]!.size.id!==b.dots[0]!.size.id) continue;
      const size=a.dots[0]!.size;
      const next=indices.map(i=>{
        const part=regions[i]!.part, choice=choices[i]!;
        const {centre,axis:dir}=marks.get(i)!;
        const dots=[-1,1].map(sign=>{
          const offset=sign*(size.minCentreDistanceMm+.02)/2;
          return { ...snap({x:centre.x+offset*dir.x,y:centre.y+offset*dir.y}),size,fixed:true };
        });
        if (dots.some(d=>sampleField(part.field,d.x,d.y)<.23*size.visible)) return;
        const grade=assess(part,pair,probes(part,pair.small.pitchMm),dots);
        if (grade.reason || grade.coverage<choice.grade.coverage || grade.worst>choice.grade.worst) return;
        return { ...choice, dots, grade, after:counts(dots,pair), feature:'pair',
          layout:'paired-strokes', roles:['primary','primary'] as CompositionRole[] };
      });
      const [left,right]=next;
      if (!left || !right) continue;
      const others=choices.flatMap((c,i)=>indices.includes(i)?[]:c.dots);
      if (left.dots.some(p=>right.dots.some(q=>!fits(p,q,pair.gap+.002))) ||
          [...left.dots,...right.dots].some(p=>others.some(q=>!fits(p,q,pair.gap+.002)))) continue;
      choices[indices[0]]=left;
      choices[indices[1]]=right;
    }
  };
}
