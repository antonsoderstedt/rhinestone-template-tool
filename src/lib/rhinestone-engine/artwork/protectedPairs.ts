import type { Stone } from '../types';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';
import { combineRows, hybridRegions } from './hybridRows';
import { dist } from './partMap';
import { snap } from './pathRows';
import { sampleField } from './regionField';
import { assess, better, probes, spec } from './sizeQuality';

type Region = ReturnType<typeof hybridRegions>[number];
type Args = Parameters<typeof combineRows>;
type Layout = NonNullable<ReturnType<typeof combineRows>>;
type Method = 'mirror' | 'donor';
const span = (r: Region) => Math.max(r.width, r.height);

// Require support in the source masks, independent of the current stone counts.
// Equal bounding boxes alone can also describe a wink or an asymmetric decoration.
function mirroredInk(a: Region, b: Region, axis: number) {
  const f = a.part.field;
  let count = 0, matched = 0;
  for (let i = 0; i < f.mask.length; i++) {
    if (!f.mask[i]) continue;
    const x = f.originX + (i % f.cols + .5) * f.cell;
    const y = f.originY + (Math.floor(i / f.cols) + .5) * f.cell;
    count++;
    if (sampleField(b.part.field, 2 * axis - x, y) > 0) matched++;
  }
  return count > 0 && matched >= .92 * count;
}

function localPair(regions: Region[], pitch: number) {
  if (regions.length < 4) return;
  const main = regions.reduce((a,b) => span(a) >= span(b) ? a : b);
  const marks = regions.filter(r => span(r) < .36 * span(main));
  let found: { a: Region; b: Region; axis: number } | undefined;
  for (const a of marks) for (const b of marks) {
    const axis = (a.x + b.x) / 2;
    if (b.x - a.x < 2 * pitch || Math.abs(axis - main.x) > .63 * pitch ||
        a.colour !== b.colour || a.part.holes.length || b.part.holes.length ||
        Math.abs(a.y - b.y) > .08 * pitch || Math.abs(a.width - b.width) > .18 * pitch ||
        Math.abs(a.height - b.height) > .18 * pitch ||
        Math.min(a.part.peak.area,b.part.peak.area) < .88 * Math.max(a.part.peak.area,b.part.peak.area)) continue;
    // A third, lower mark must corroborate the axis. Abstain on multiple pairs.
    if (!marks.some(c => c !== a && c !== b && Math.abs(c.x - axis) < .18 * pitch &&
        c.y > a.y + pitch && c.y < a.y + 6 * pitch)) continue;
    if (found) return;
    found = { a, b, axis };
  }
  if (found && mirroredInk(found.a, found.b, found.axis) && mirroredInk(found.b, found.a, found.axis)) return found;
}

function row(stones: Stone[], region: Region) {
  return stones.filter(s => s.metadata?.layerColour === region.colour &&
    sampleField(region.part.field, s.center.x, s.center.y) > 0);
}

function matches(left: Stone[], right: Stone[], axis: number, pitch: number) {
  return left.length === right.length && left.every(s => right.some(t =>
    dist({x:2 * axis - s.center.x, y:s.center.y}, t.center) < .08 * pitch));
}

// Hybrid grouping uses the frame centre. It may have already imported only
// part of this local pair or two misaligned marks. Roll that import back before
// considering alternatives. Preserve all unrelated groups whenever they fit.
function checkedBase(base: Layout, primary: Stone[], a: Region, b: Region, axis: number, recipe: Args[1], regions: Region[]) {
  const {shape, stones} = base;
  const left = row(stones,a), right = row(stones,b);
  const old = new Set([...left,...right]);
  const changes = [left,right].filter(side => side.some(s => s.metadata?.hybridSource && s.metadata.hybridSource !== shape)).length;
  if (!changes) return base;
  const l = row(primary,a), r = row(primary,b);
  const stock = l[0];
  if (stock && r.length && left.length >= Math.max(l.length,r.length) &&
      matches(left,right,axis,spec(stock.stoneSize,recipe.profile).pitchMm) &&
      [...l,...r,...old].every(s => s.stoneSize === stock.stoneSize && s.metadata?.stoneColour === stock.metadata?.stoneColour) &&
      [...old].every(s => s.metadata?.hybridSource === left[0]?.metadata?.hybridSource)) {
    return {...base, stones:stones.map(s => old.has(s) ? {...s,metadata:{...s.metadata,protectedPair:true}} : s)};
  }
  const retained = stones.filter(s => !old.has(s));
  for (const [region, group] of [[a,l],[b,r]] as const) {
    for (const s of group) retained.push({...s,metadata:{...s.metadata,partId:'hybrid-'+regions.indexOf(region),hybridSource:shape}});
  }
  if (new Set(retained.map(s=>s.id)).size !== retained.length ||
      (recipe.mode === 'both' && new Set(retained.map(s=>s.stoneSize)).size !== 2) ||
      minimumHoleGap(retained) < getMinimumEdgeSpacingMm(recipe.profile)) return {shape, stones:primary, changes:0};
  return {shape, stones:retained, changes:base.changes - changes};
}

/** Optional atomic refinement of a hybrid result. Only the two supported marks
 * may change. The original, including every other ID and lock, is the fallback. */
export function protectedPairs(artwork: Args[0], recipe: Args[1], candidates: Args[2],
  regions = hybridRegions(artwork,recipe)): (Layout & {pairMethod?: Method}) | undefined {
  const mixed = combineRows(artwork,recipe,candidates,regions);
  if (!mixed || candidates[mixed.shape]?.some(s => s.metadata?.locked)) return mixed;
  const preferred = spec(recipe.pair[recipe.mode === 'small' ? 0 : 1], recipe.profile);
  const match = localPair(regions, preferred.pitchMm);
  if (!match) return mixed;
  const { a, b, axis } = match;
  const base = checkedBase(mixed,candidates[mixed.shape]!,a,b,axis,recipe,regions);
  const { shape, stones: baseline } = base;
  const left = row(baseline,a), right = row(baseline,b);
  if (!left.length || !right.length) return base;
  const size = spec(left[0]!.stoneSize, recipe.profile);
  const sameStock = (s: Stone) => s.stoneSize === size.id && s.holeDiameterMm === size.holeDiameterMm &&
    s.metadata?.stoneColour === left[0]!.metadata?.stoneColour;
  const original = new Set([...left,...right]);
  if ([...original].some(s => s.metadata?.locked || s.metadata?.protectedPair || !sameStock(s))) return base;

  const reflected = (s: Stone) => snap({ x:2 * axis - s.center.x, y:s.center.y });
  const gap = getMinimumEdgeSpacingMm(recipe.profile);
  const grade = (r: Region, stones: Stone[]) => assess(r.part, {small:size, large:size, gap},
    probes(r.part,size.pitchMm), stones.map(s => ({ ...s.center, size, fixed:true })));
  const before = [grade(a,left), grade(b,right)];
  const attempt = (l: Stone[], r: Stone[], method: Method, source?: Layout['shape']) => {
    // Only repair missing stones. A sub-cell shift in the same one-stone
    // layout must not pre-empt a complete pair available in another source.
    if (l.length < Math.max(left.length,right.length) || l.length + r.length <= original.size ||
        [...l,...r].some(s => !sameStock(s)) ||
        !matches(l,r,axis,size.pitchMm)) return;
    // Each replaced side must improve separately. A very good left side
    // cannot compensate for a lost endpoint or off-mask stone on the right.
    const removed = new Set<Stone>(), added: Stone[] = [];
    let changes = 0;
    for (const [i, region, old, next] of [[0,a,left,l],[1,b,right,r]] as const) {
      if (next === old) continue;
      if (!better(grade(region,next),before[i]!)) return;
      old.forEach(s => removed.add(s));
      const partId = 'hybrid-' + regions.indexOf(region);
      next.forEach((s,j) => added.push({ ...s, id:partId + '-pair-' + j, metadata:{
        ...s.metadata, partId, protectedPair:true, pairMethod:method, hybridSource:source ?? s.metadata?.hybridSource ?? shape
      }}));
      changes++;
    }
    // Mark the stationary counterpart too. Later local edits must not split
    // this transaction by replacing just the group that kept its old IDs.
    const retained = baseline.filter(s => !removed.has(s)).map(s => original.has(s)
      ? { ...s, metadata:{ ...s.metadata, protectedPair:true } } : s);
    const stones = [...retained, ...added];
    if (new Set(stones.map(s=>s.id)).size !== stones.length || minimumHoleGap(stones) < gap) return;
    return {shape, stones, changes:base.changes + changes, pairMethod:method};
  };
  for (const source of ['curves','area','focus'] as const) {
    const stones = candidates[source];
    if (!stones) continue;
    const result = attempt(row(stones,a), row(stones,b), 'donor', source);
    if (result) return result;
  }
  if (left.length === right.length) return base;
  const mirror = (s: Stone) => ({...s, center:reflected(s)});
  const trial = left.length > right.length ? attempt(left,left.map(mirror),'mirror')
    : attempt(right.map(mirror),right,'mirror');
  return trial ?? base;
}
