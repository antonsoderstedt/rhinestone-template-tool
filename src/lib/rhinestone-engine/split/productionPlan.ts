import { planSplitForMat, type SplitPlan } from './splitForMat';
import type { RhinestoneTemplate, Stone } from '../types';

export function productionPlan(template:RhinestoneTemplate, short:number, long:number, padding:number): SplitPlan {
  if (![short,long,padding].every(Number.isFinite) || padding<0 || 2*padding>=short || short>long) throw Error('Invalid usable mat size');
  const limits = {shortSideMm:short-2*padding, longSideMm:long-2*padding};
  const groups = new Map<string,Stone[]>();
  for (const s of template.stones) {
    const key = s.stoneSize + '/' + String(s.metadata?.stoneColour ?? s.metadata?.layerColour ?? '#ffffff').toLowerCase();
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(s);
  }
  const whole = planSplitForMat(template,limits);
  if(groups.size<=1) return whole;
  const plans = [...groups.values()].map(stones=>planSplitForMat({...template,stones},limits));
  const parts = plans.flatMap(a=>a.parts).map((part,i)=>({...part,index:i+1}));
  return {...whole,parts, fitsWhole:false, splittable:plans.every(a=>a.splittable),
    seamCrossings:plans.reduce((n,a)=>n+a.seamCrossings,0),columnCount:plans.reduce((n,a)=>n+a.columnCount,0),
    rowCounts:plans.flatMap(a=>a.rowCounts),verticalSeamsMm:[],horizontalSeamsMm:[]};
}
