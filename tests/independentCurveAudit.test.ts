import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Bird } from 'lucide-react';
import { expect, it } from 'vitest';
import { artworkShapes } from '@/app/lib/artworkShapes';
import { planArtwork } from '@/app/editor/auto/compute';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { accentLine, assertValid, autoProject, change, dist, localChoice, openProject, partOf, protect,
  type AutoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { productionPlan } from '@/src/lib/rhinestone-engine/split/productionPlan';

const ring = '<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="M0 50 A50 50 0 1 0 100 50 A50 50 0 1 0 0 50Z M25 50 A25 25 0 1 0 75 50 A25 25 0 1 0 25 50Z"/></svg>';
async function projects(source:string,width=100,autoRows:Recipe['autoRows']='curves') {
  const recipe:Recipe={name:'Trial',source,width,autoRows,profile:'magic-flock-cricut-maker',design:'balanced',pair:['SS6','SS10'],mode:'auto'};
  const layers=await sizeLayers({type:'svg',svg:source,widthMm:width},true);
  const p=await planArtwork(layers,recipe);
  const holes=p.parts.flatMap(part=>part.holes.filter(h=>h.radius>0).map(h=>({...h,part:part.id})));
  return {auto:autoProject(recipe,p.auto!.template.stones,'auto',p.auto!.focus,holes),
    small:()=>autoProject(recipe,p.alternatives.small!.template.stones,'small',undefined,holes),
    large:()=>p.alternatives.large!.template};
}
function reopen(p: AutoProject) {
  const restored=openProject(JSON.stringify(p));
  expect(restored).toEqual(p);
  assertValid(restored);
  return restored;
}

it.each(artworkShapes)('A3 restores $label after two successive substitutions with locked neighbours',async({svg})=>{
  const {auto,small}=await projects(svg);
  const first=auto.stones[0]!,part=partOf(first);
  const outside=(p:AutoProject)=>p.stones.filter(s=>partOf(s)!==part);
  const neighbour=outside(auto)[0]!;
  const start=protect(auto,neighbour.id,'stone');
  const snapshot=JSON.stringify(start);
  const one=localChoice(start,small(),first.id);
  const two=localChoice(one,auto,one.stones.find(s=>partOf(s)===part)!.id);
  expect(JSON.stringify(start)).toEqual(snapshot);
  for(const current of [one,two]) {
    expect(outside(current)).toEqual(outside(auto));
    expect(current.geometry).toEqual([neighbour.id]);
    expect(new Set(current.stones.map(s=>s.id)).size).toBe(current.stones.length);
    reopen(current);
  }
  expect(two.edits.slice(0,-1)).toEqual(one.edits);
  expect(two.edits.length).toBe(start.edits.length+2);
  const collision={...auto,stones:auto.stones.map(s=>s===first?{...s,center:neighbour.center}:s)};
  expect(()=>localChoice(start,collision,first.id)).toThrow();
});

const cases=[
  {name:'cat',svg:artworkShapes.find(s=>s.id==='cat')!.svg,width:100,first:14,last:20},
  {name:'bird',svg:renderToStaticMarkup(createElement(Bird,{size:540,strokeWidth:.65,color:'#000000'})),width:100,first:16,last:22},
  {name:'Smooch',svg:readFileSync('tests/fixtures/artwork/smooch-wordmark.svg','utf8'),width:350,first:0,last:4},
];
it.each(cases)('M4 moves only the marked interval on $name and preserves existing locks',async({svg,width,first,last})=>{
  const {auto}=await projects(svg,width);
  const before=protect(auto,auto.stones.at(-1)!.id,'stone');
  const a=before.stones[first]!.id,b=before.stones[last]!.id;
  const after=reopen(accentLine(before,a,b));
  expect(after.geometry).toContain(auto.stones.at(-1)!.id);
  const moves=after.stones.filter((s,i)=>dist(s.center,before.stones[i]!.center)>.001);
  expect(moves.length).toBeGreaterThan(0);
  after.stones.forEach((s,i)=>{
    const original=before.stones[i]!;
    if (i<=first || i>=last) expect(s).toEqual(original);
    expect(s.stoneSize).toEqual(original.stoneSize);
  });
  expect(()=>accentLine(protect(before,moves[0]!.id,'stone'),a,b)).toThrow();
  expect(()=>localChoice(after,{...before,recipe:{...before.recipe,width:width+1}},a)).toThrow();
});

it('A9 reassembles all 340 ring stones on both mat formats, including mirrored proofs',async()=>{
  const {auto,large}=await projects(ring,302.4);
  const template=large();
  const project={...auto,stones:template.stones,recipe:{...auto.recipe,mode:'large' as const}};
  expect(template.stones.length).toBe(340);
  for(const [short,long,parts] of [[280,280,3],[292.1,596.9,2]] as const) for(const padding of [1,5]) {
    const plan=productionPlan(template,short,long,padding);
    expect(plan.parts).toHaveLength(parts);
    for(const mirror of [false,true]) {
      const pack=proof(project,short,mirror,long,padding);
      const measured=verifyProof(project,pack);
      expect(measured.count).toBe(340);
      expect(measured.deviation).toBeLessThan(.0001);
      expect(new Set(pack.files.flatMap(f=>f.ids)).size).toBe(340);
      expect(pack.files.map(f=>f.ids)).toEqual(plan.parts.map(p=>p.stones.map(s=>s.id)));
      for(const f of pack.files) {
        expect(Math.min(f.width,f.height)).toBeLessThanOrEqual(short);
        expect(Math.max(f.width,f.height)).toBeLessThanOrEqual(long);
      }
    }
  }
},30000);

it.each(['curves','area'] as const)('A4 reopens a protected ring after a local change in %s',async mode=>{
  const {auto,small}=await projects(ring,100,mode);
  const protectedRing=change(auto,auto.stones[0]!.id,'opening');
  expect(protectedRing.openings).toHaveLength(1);
  const swapped=localChoice(protectedRing,small(),auto.stones[0]!.id);
  expect(reopen(swapped).openings).toEqual(protectedRing.openings);
},30000);
