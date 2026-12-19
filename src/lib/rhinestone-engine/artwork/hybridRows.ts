import type { Stone } from '../types';
import type { Recipe } from '../project/autoProject';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';
import type { ArtworkLayers } from './layers';
import { analyseParts, dist, type Part } from './partMap';
import { buildRegionField, sampleField } from './regionField';
import { assess, probes, spec, type Pair } from './sizeQuality';

const methods = ['curves', 'area', 'focus'] as const;
type Method = typeof methods[number];
type Sources = Partial<Record<Method, Stone[]>>;
type Region = { part: Part; colour: string; width: number; height: number; x: number; y: number };

export function hybridRegions(artwork: ArtworkLayers, recipe: Recipe) {
  const size = spec(recipe.pair[recipe.mode==='small'?0:1], recipe.profile);
  const regions: Region[] = [];
  if (artwork.grid.cols*artwork.grid.rows*artwork.layers.filter(l=>l.role==='stones').length > 6000000) return regions;
  for (const layer of artwork.layers) {
    if (layer.role !== 'stones' || !layer.areaMm2) continue;
    const parts = analyseParts({ field: buildRegionField(layer.mask), shapes: [], pitch: size.pitchMm,
      hole: size.holeDiameterMm, minimum: size.minCentreDistanceMm });
    if (!parts.length || parts.length + regions.length > 128) return [];
    for (const part of parts) {
      const { cell, cols, rows, originX, originY } = part.field;
      regions.push({ part, colour: layer.colour, width: (cols-6)*cell, height: (rows-6)*cell,
        x: originX + cols*cell/2, y: originY + rows*cell/2 });
    }
  }
  return regions;
}

// Only pair two similar, horizontally aligned marks when they are also
// symmetric about the dominant component. A shared source prevents one-sided edits.
function detailGroups(details: Region[], main: Region, pitch: number) {
  const left = new Set(details);
  const groups: Region[][] = [];
  for (const a of details) {
    if (!left.delete(a)) continue;
    const other = [...left].find(b => a.colour === b.colour &&
      Math.abs(a.x+b.x-2*main.x) < .45*pitch && Math.abs(a.y-b.y) < .3*pitch &&
      Math.abs(a.width-b.width) < .25*pitch && Math.abs(a.height-b.height) < .25*pitch &&
      Math.min(a.part.peak.area,b.part.peak.area) > .84*Math.max(a.part.peak.area,b.part.peak.area));
    if (other) left.delete(other);
    groups.push(other ? [a,other] : [a]);
  }
  return groups;
}

function grade(region: Region, stones: Stone[], pair: Pair, outline: boolean) {
  const { part } = region;
  if (!stones.length) return 8;
  const dots = stones.map(s => ({ ...s.center, fixed: true,
    size: s.stoneSize === pair.small.id ? pair.small : pair.large }));
  const samples = probes(part,pair.small.pitchMm);
  // Judge a silhouette on its boundary band. A solid interior must not
  // win an outline decision just because it has several hundred more dots.
  const edge = outline ? samples.filter(p=>sampleField(part.field,p.x,p.y) < pair.large.pitchMm*.75) : [];
  const g = assess(part,pair,edge.length ? edge : samples,dots);
  if (g.reason) return 7;
  return g.error + .12*g.worst;
}

export function combineRows(artwork: ArtworkLayers, recipe: Recipe, candidates: Sources,
  regions = hybridRegions(artwork,recipe)) {
  const pair = { small: spec(recipe.pair[0],recipe.profile), large: spec(recipe.pair[1],recipe.profile),
    gap: getMinimumEdgeSpacingMm(recipe.profile) };
  function valid(stones:Stone[]) {
    const sizes = new Set(stones.map(s=>s.stoneSize));
    if (!stones.length || (recipe.mode==='both' && sizes.size!==2)) return false;
    return stones.every(s=>{
      const size = s.stoneSize===pair.small.id ? pair.small : pair.large;
      return (recipe.mode==='auto' || recipe.mode==='both' || s.stoneSize===pair[recipe.mode].id) &&
        size.id===s.stoneSize && size.holeDiameterMm===s.holeDiameterMm &&
        Number.isFinite(s.center.x) && Number.isFinite(s.center.y);
    }) && minimumHoleGap(stones)>=pair.gap;
  }
  const sources = methods.filter(m => candidates[m] && valid(candidates[m]!));
  const first = sources[0];
  if (!first) return;
  const unchanged = { shape:first, stones:candidates[first]!, changes:0 };
  if (!regions.length || unchanged.stones.some(s=>s.metadata?.locked)) return unchanged;
  const span = (r:Region)=>Math.max(r.width,r.height);
  const main = regions.reduce((a,b)=>span(a)>=span(b)?a:b);
  const outlines = regions.filter(r=>span(r)>=.55*span(main));
  const details = regions.filter(r=>!outlines.includes(r));
  const owned = new Map<Stone,Region>();
  for (const m of sources) for (const stone of candidates[m]!) {
    const r = regions.find(r=>r.colour===stone.metadata?.layerColour &&
      sampleField(r.part.field,stone.center.x,stone.center.y)>0);
    if (r) owned.set(stone,r);
  }
  const rows = new Map(regions.map(r=>[r,new Map(sources.map(m=>{
    const stones=candidates[m]!.filter(s=>owned.get(s)===r);
    return [m,{stones,score:grade(r,stones,pair,outlines.includes(r))}];
  }))]));
  const row = (r:Region,m:Method)=>rows.get(r)!.get(m)!;
  // Do not move an ambiguous boundary or choose an outline that erases
  // a component. An inconclusive score retains the authored curve order.
  let shape:Method=first;
  const shapeScore = (m:Method)=>outlines.reduce((sum,r)=>sum+row(r,m).score*span(r),0);
  for (const m of sources) {
    if (candidates[m]!.some(s=>!owned.has(s) || s.metadata?.locked) || regions.some(r=>
      row(r,shape).stones.length && !row(r,m).stones.length)) continue;
    if (shapeScore(m)<shapeScore(shape)*.93 && outlines.every(r=>row(r,m).score<7)) shape=m;
  }
  let stones = candidates[shape]!.slice(), changes=0;
  if (stones.some(s=>!owned.has(s) || s.metadata?.locked)) return unchanged;
  const provenance = new Map<Stone,Method>();
  for (const group of detailGroups(details,main,pair.large.pitchMm)) {
    const original = group.map(r=>row(r,shape));
    const remaining = stones.filter(s=>!group.includes(owned.get(s)!));
    const trials = sources.filter(m=>m!==shape).map(m=>{
      const replacements=group.map(r=>row(r,m));
      return {m,replacements,error:replacements.reduce((sum,r)=>sum+r.score,0)};
    }).sort((a,b)=>a.error-b.error);
    for (const {m,replacements} of trials) {
      if (replacements.some((r,i)=>!r.stones.length || r.score>=7 ||
          r.score>=original[i]!.score-.012 || r.stones.length!==replacements[0]!.stones.length)) continue;
      const donated = replacements.flatMap(r=>r.stones);
      if (group.length===2) {
        const [a,b]=replacements.map(r=>r.stones);
        if (a!.some(s=>!b!.some(t=>s.stoneSize===t.stoneSize &&
            dist({x:2*main.x-s.center.x,y:s.center.y},t.center)<.35*pair.large.pitchMm))) continue;
      }
      const trial = [...remaining,...donated];
      if (!valid(trial)) continue;
      donated.forEach(s=>provenance.set(s,m));
      stones=trial;
      changes+=group.length;
      break;
    }
  }

  const names=new Map(regions.map((r,i)=>[r,'hybrid-'+i]));
  return {shape,changes,stones:stones.map((s,i)=>({
    ...s,id:changes ? 'hybrid-stone-'+i : s.id,metadata:{...s.metadata,partId:names.get(owned.get(s)!)!,
      hybridSource:provenance.get(s)??shape}
  }))};
}
