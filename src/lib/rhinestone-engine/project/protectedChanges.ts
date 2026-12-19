import type { Stone } from '../types';
import { assertValid, colourOf, localChoice, partOf, type AutoProject } from './autoProject';

// IDs and the generator's iteration order are immaterial to a visual comparison.
export function positionKey(s: Stone) {
  return [s.center.x,s.center.y,s.stoneSize,s.holeDiameterMm,colourOf(s)].join('/');
}

export function distinctProjects(projects: AutoProject[]) {
  const seen=new Set<string>();
  return projects.filter(p=>{
    const key=p.stones.map(positionKey).sort().join('|');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// An explicit local edit has a stricter contract than choosing an entirely new
// design. Never silently shrink a group, borrow a different layer or split a pair.
export function checkedSwap(p: AutoProject, option: AutoProject, part: string) {
  const original=p.stones.filter(s=>partOf(s)===part);
  const replacement=option.stones.filter(s=>partOf(s)===part);
  if (!original.length || replacement.length<original.length ||
      p.recipe.mode!==option.recipe.mode || p.recipe.profile!==option.recipe.profile ||
      p.recipe.design!==option.recipe.design ||
      original.some(s=>s.metadata?.locked || s.metadata?.protectedPair) ||
      replacement.some(s=>s.metadata?.protectedPair)) throw Error('Den skyddade delen behöver en fullständig ersättning.');
  const layers=new Set(original.map(s=>s.metadata?.layerColour));
  if (layers.size!==1 || new Set(original.map(colourOf)).size!==1 ||
      replacement.some(s=>!layers.has(s.metadata?.layerColour))) throw Error('Färglagren skiljer sig åt.');
  const rows=new Set(replacement.map(s=>s.metadata?.rowId??s.metadata?.partId));
  if (original.some(s=>s.metadata?.rowId!==undefined&&!rows.has(s.metadata.rowId)))
    throw Error('Förslaget saknar en skyddad rad.');
  const next=localChoice(p,option,original[0]!.id);
  assertValid(next);
  return next;
}
