import type { Point } from '../types/index';
import { dist, sampler } from './partMap';
import { sampleField, type RegionField } from './regionField';

export type BranchInfo = { widthMm:number; lengthMm:number };
export type RowTrace = { points: Point[]; pitch: number; field?: RegionField; branch?:BranchInfo };

// Compare the intended visible span with the final centres, not the ordinal
// position of a stone. Shared corners may be supplied by a neighbouring row.
// Do not measure across separate paths or paint occluded by another layer.
export function largestRowGap(rows: RowTrace[], centres: Point[]) {
  return traceRowGaps(rows,centres).focus;
}

export function traceRowGaps(rows: RowTrace[], centres: Point[]) {
  let worst=0, focus: Point | undefined;
  let branchLoss: (Point & BranchInfo) | undefined, longest=0;
  if (!rows.length) return { focus, branchLoss };
  const cell=rows.reduce((m,r)=>Math.max(m,r.pitch),0);
  const index=new Map<string,Point[]>();
  for (const point of centres) {
    const key=Math.floor(point.x/cell)+','+Math.floor(point.y/cell);
    const bucket=index.get(key) ?? [];
    bucket.push(point);
    index.set(key,bucket);
  }
  function covered(point:Point,radius:number) {
    const col=Math.floor(point.x/cell), row=Math.floor(point.y/cell);
    for(let i=col-1;i<=col+1;i++) for(let j=row-1;j<=row+1;j++) {
      if (index.get(i+','+j)?.some(p=>dist(p,point)<=radius)) return true;
    }
    return false;
  }
  for (const {points,pitch,field,branch} of rows) {
    const {at,length}=sampler(points);
    if(length<pitch) continue;
    const steps=Math.ceil(8*length/pitch);
    let start=0;
    for(let i=0;i<=steps;i++) {
      const p=at(i*length/steps);
      if ((field && sampleField(field,p.x,p.y)<0) || covered(p,.72*pitch)) { start=i+1; continue; }
      const missing=(i-start+1)*length/steps;
      if (missing > .35*pitch && (missing > worst || (branch && missing>longest))) {
        const {x,y}=at((i+start)*length/(2*steps));
        if (missing>worst) { focus={x,y}; worst=missing; }
        if (branch && missing>longest) { branchLoss={x,y,...branch}; longest=missing; }
      }
    }
  }
  return { focus, branchLoss };
}
