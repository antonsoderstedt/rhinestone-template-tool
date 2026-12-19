import { expect, it } from 'vitest';
import { sizeLayers } from '@/app/editor/sizeComparison';
import { protectedPairs } from '@/src/lib/rhinestone-engine/artwork/protectedPairs';
import { combineRows } from '@/src/lib/rhinestone-engine/artwork/hybridRows';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Stone } from '@/src/lib/rhinestone-engine/types';

const recipe: Recipe = { name:'Asymmetric frame', source:'test', width:101.6, profile:'magic-flock-cricut-maker',
  design:'balanced', pair:['SS6','SS10'], mode:'large' };
const middle = 'M44 46H56L50 56Z';
const right = 'M68 28H72V36H68Z';
async function artwork(mark = right, marker = middle) {
  // The actual pair axis is 0.8 mm left of the frame's centre.
  const svg = '<svg viewBox="0 0 101.6 80"><path fill-rule="evenodd" d="M0 0H100V8L101.6 16L100 24V80H0Z ' +
    'M4 4H96V76H4Z M28 28H32V36H28Z ' + mark + ' ' + marker + '"/></svg>';
  return sizeLayers({type:'svg',svg,widthMm:recipe.width},true);
}
function dot(x:number, y:number, size:'SS6'|'SS10'='SS10'): Stone {
  return {id:x+'-'+y,center:{x,y},stoneSize:size,holeDiameterMm:spec(size,recipe.profile).holeDiameterMm,
    metadata:{layerColour:'#000000',stoneColour:'#000000'}};
}
const frame = Array.from({length:24},(_,i)=>dot(12+i*4.1,12));
const nose = dot(60,59);
const left = [dot(40,40),dot(40,44.1)], both = [...left,dot(80,40),dot(80,44.1)];
const sparse = [...frame,dot(40,42),dot(80,42),nose];
const uneven = [...frame,...left,dot(80,42),nose];

it('borrows both marks together without changing any other hybrid stone or donor',async()=>{
  const art=await artwork(), candidates={curves:sparse, area:[...frame,dot(40.001,42),dot(80.001,42),nose], focus:[...frame,...both,nose]};
  const input=JSON.stringify(candidates);
  const old=combineRows(art,recipe,candidates)!;
  const result=protectedPairs(art,recipe,candidates)!;
  expect(old.stones).toHaveLength(sparse.length);
  expect(result.pairMethod).toBe('donor');
  expect(result.stones.filter(s=>s.metadata?.pairMethod).map(s=>s.center)).toEqual(both.map(s=>s.center));
  expect(result.stones.filter(s=>!s.metadata?.pairMethod)).toEqual(old.stones.filter(s=>s.center.y!==42));
  expect(new Set(result.stones.map(s=>s.id)).size).toBe(result.stones.length);
  expect(result.stones.filter(s=>s.metadata?.protectedPair).map(s=>s.center)).toEqual(both.map(s=>s.center));
  expect(minimumHoleGap(result.stones)).toBeGreaterThanOrEqual(.508);
  expect(protectedPairs(art,recipe,candidates)).toEqual(result);
  expect(JSON.stringify(candidates)).toBe(input);
});

it('repairs only the sparse side when no complete source exists',async()=>{
  const art=await artwork(), candidates={curves:uneven};
  const result=protectedPairs(art,recipe,candidates)!;
  expect(result.pairMethod).toBe('mirror');
  expect(result.stones.map(s=>s.center)).toEqual(expect.arrayContaining(both.map(s=>s.center)));
  expect(result.stones.filter(s=>s.metadata?.pairMethod)).toHaveLength(2);
  expect(result.stones.filter(s=>s.metadata?.protectedPair).map(s=>s.center)).toEqual(both.map(s=>s.center));
  expect(minimumHoleGap(result.stones)).toBeGreaterThanOrEqual(.508);
});

it('holds for blinks, tilt, dissimilar marks, two supported pairs or missing evidence',async()=>{
  const candidates={curves:uneven};
  for(const art of [
    await artwork('M68 31H72V33H68Z'),
    await artwork('M68 29H72V37H68Z'),
    await artwork('M68 28H72V36H68L68.9 32Z'),
    await artwork(right+' M18 28H22V36H18Z M78 28H82V36H78Z'),
    await artwork(right,''),
    await artwork(right,'M50 46H62L56 56Z')
  ]) expect(protectedPairs(art,recipe,candidates)).toEqual(combineRows(art,recipe,candidates));
});

it('respects protected stones, colours, absent sides, collisions and inventory',async()=>{
  const art=await artwork();
  const locked=uneven.map(s=>({...s,metadata:{...s.metadata,locked:s.center.x===80}}));
  const dyed=uneven.map(s=>({...s,metadata:{...s.metadata,stoneColour:s.center.x===80?'#abcdef':'#000000'}}));
  for (const curves of [locked,dyed,uneven.filter(s=>s.center.x!==80),[...uneven,dot(80,47)]]) {
    expect(protectedPairs(art,recipe,{curves})).toEqual(combineRows(art,recipe,{curves}));
  }
  expect(protectedPairs(art,{...recipe,mode:'both'},{curves:uneven})).toBeUndefined();
  const small=both.map(s=>dot(s.center.x,s.center.y,'SS6'));
  expect(protectedPairs(art,recipe,{curves:sparse,area:[...frame,...small,nose]})!.stones).toHaveLength(sparse.length);
});

it('rejects a donor that cannot supply a matching second mark or changes its colour',async()=>{
  const art=await artwork();
  const offCentre=[...left,dot(80.6,40),dot(80.6,44.1)];
  const otherColour=both.map(s=>({...s,metadata:{...s.metadata,stoneColour:'#cc0033'}}));
  for (const donor of [offCentre,otherColour,[...left,dot(80,42)]]) {
    const candidates={curves:sparse,focus:[...frame,...donor,nose]};
    const result=protectedPairs(art,recipe,candidates)!;
    expect(result.stones.map(s=>s.center)).toEqual(expect.arrayContaining(sparse.map(s=>s.center)));
    expect(result.stones).toHaveLength(sparse.length);
    expect(result.pairMethod).toBeUndefined();
  }
});

it('keeps both required sizes when borrowing a pair',async()=>{
  const art=await artwork(), mix={...recipe,mode:'both' as const};
  const smallNose=dot(60,59,'SS6');
  const fixedNose={...smallNose,metadata:{...smallNose.metadata,locked:true}};
  const candidates={curves:[...sparse.slice(0,-1),smallNose],
    focus:[...frame,...both,fixedNose]};
  const result=protectedPairs(art,mix,candidates)!;
  expect(result.pairMethod).toBe('donor');
  expect(result.stones.filter(s=>s.stoneSize==='SS6')).toEqual(combineRows(art,mix,candidates)!.stones.filter(s=>s.stoneSize==='SS6'));
  expect(result.stones.filter(s=>s.metadata?.protectedPair)).toHaveLength(4);
});
