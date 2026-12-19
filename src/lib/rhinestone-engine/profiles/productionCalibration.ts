import {resolveStoneSpacing} from '../spacing/resolveStoneSpacing';
import {minimumHoleGap} from '../quality/artworkQuality';
import {getMinimumEdgeSpacingMm} from './materialProfiles';
import type { RhinestoneTemplate, Stone } from '../types';
import { getDefaultMaterialProfile } from './materialProfiles';

/** Structural type shared with editors; the engine never reads the browser's active profile. */
export interface Measurements {
  approvedAt?: string;
  recheckRequestedAt?: string;
  materialProfileId?: string;
  overrides?: readonly { stoneSize: string; holeDiameterMm: number }[];
}

export function measuredHoles(profile?: Measurements | null, material = getDefaultMaterialProfile().id) {
  const values = new Map<string, number>();
  if (!profile?.approvedAt || profile.recheckRequestedAt || profile.materialProfileId !== material) return values;
  const seen = new Set<string>();
  for (const {stoneSize, holeDiameterMm} of profile.overrides ?? []) {
    if (seen.has(stoneSize) || !Number.isFinite(holeDiameterMm) || holeDiameterMm <= 0) values.delete(stoneSize);
    else values.set(stoneSize, holeDiameterMm);
    seen.add(stoneSize);
  }
  return values;
}

export function carryApproval(before: Measurements | undefined, after: Measurements) {
  if (!before?.approvedAt || before.materialProfileId !== after.materialProfileId) return undefined;
  const values = measuredHoles(before);
  const next = measuredHoles({...after, approvedAt:before.approvedAt});
  return values.size > 0 && values.size === next.size && next.size === after.overrides?.length &&
    [...next].every(([size, diameter]) => values.get(size) === diameter) ? before.approvedAt : undefined;
}

export function coversTemplate(template: Pick<RhinestoneTemplate,'stones'>, profile?: Measurements | null, material = getDefaultMaterialProfile().id) {
  const values = measuredHoles(profile, material);
  return template.stones.length > 0 && template.stones.every(s => {
    const d = values.get(s.stoneSize);
    return !s.metadata?.unidentifiedDiameter && d !== undefined && Math.abs(d - s.holeDiameterMm) < 0.000001;
  });
}

/** Preserve fixed, authored holes. Measured values never move a centre or silently delete a stone. */
export function applyHoleValues(stones: Stone[], values: ReadonlyMap<string, number>): Stone[] {
  if (!values.size) return stones;
  let changed = false;
  const result = stones.map(stone => {
    const d = values.get(stone.stoneSize);
    if (!d || d === stone.holeDiameterMm || stone.metadata?.importedDiameterMm !== undefined || stone.metadata?.unidentifiedDiameter) return stone;
    changed = true;
    return {...stone, holeDiameterMm:d};
  });
  return changed ? result : stones;
}

export function applyMeasuredHoles(template: RhinestoneTemplate, profile?: Measurements | null) {
  const stones = applyHoleValues(template.stones, measuredHoles(profile));
  return stones === template.stones ? template : {...template, stones};
}

// Generated candidates may be nudged to accommodate larger holes. A failed
// adjustment leaves the original positions intact for the export check.
export function fitGenerated(template:RhinestoneTemplate) {
  const gap=getMinimumEdgeSpacingMm();
  if(template.metadata?.printId || template.source==='vendor' || template.stones.some(s=>s.metadata?.importedDiameterMm!==undefined ||
    s.metadata?.unidentifiedDiameter || s.metadata?.sourcePoint || s.metadata?.locked) ||
    minimumHoleGap(template.stones)>=gap) return template;
  const solved=resolveStoneSpacing(template,{strategy:'nudge',minGapMm:gap+.002});
  if(solved.stones.length!==template.stones.length || minimumHoleGap(solved.stones)<gap)return template;
  const byId=new Map(solved.stones.map(s=>[s.id,s]));
  const stones=template.stones.map(s=>byId.get(s.id)??s);
  if(stones.some((s,i)=>Math.hypot(s.center.x-template.stones[i]!.center.x,s.center.y-template.stones[i]!.center.y)>.25))return template;
  return {...template,stones};
}
