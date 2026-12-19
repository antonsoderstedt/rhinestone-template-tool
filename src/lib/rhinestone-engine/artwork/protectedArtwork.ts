import type { Stone } from '../types';
import type { Recipe } from '../project/autoProject';
import { minimumHoleGap } from '../quality/artworkQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import type { ArtworkLayers } from './layers';
import { hybridRegions } from './hybridRows';
import { dist } from './partMap';
import { buildRegionField, emptyMask, sampleField, type Grid } from './regionField';
import { spec } from './sizeQuality';

type Role = 'line' | 'filled' | 'uncertain';
type Regions = ReturnType<typeof hybridRegions>;

function sameGrid(a: Grid, b: Grid) {
  return Number.isFinite(a.originX + a.originY + a.cell) && a.cell > 0 && a.cols > 0 && a.rows > 0 && a.cols === b.cols && a.rows === b.rows &&
    a.originX === b.originX && a.originY === b.originY && a.cell === b.cell;
}

/** Only layers sampled on the original, uncropped physical frame can exchange coordinates. */
export function registeredArtwork(art: ArtworkLayers, dark: ArtworkLayers) {
  return art.scale > 0 && Number.isFinite(art.scale) && art.scale === dark.scale && sameGrid(art.grid,dark.grid) &&
    [art,dark].every(a=>a.layers.every(({mask})=>sameGrid(mask,a.grid) && mask.data.length === a.grid.cols*a.grid.rows));
}

function visibleBounds(art: ArtworkLayers) {
  const {cols, rows, originX, originY, cell}=art.grid;
  let left=cols,top=rows,right=-1,bottom=-1;
  for (const {role,mask} of art.layers) if (role==='stones') {
    for(let i=0;i<mask.data.length;i++) if (mask.data[i]) {
      const col=i%cols, row=Math.floor(i/cols);
      left=Math.min(left,col); right=Math.max(right,col);
      top=Math.min(top,row); bottom=Math.max(bottom,row);
    }
  }
  return right<0?null:{x:originX+left*cell,y:originY+top*cell,width:(right-left+1)*cell,height:(bottom-top+1)*cell};
}

function regionsFor(art: ArtworkLayers, recipe: Recipe) {
  try { return hybridRegions(art,recipe); }
  catch(e) {
    if (e instanceof RangeError && e.message.includes('Component analysis budget exceeded')) return [];
    throw e;
  }
}

/** Measure painted components separately. A crossing can be locally thick even in thin line art. */
export function protectedIntent(art: ArtworkLayers, recipe: Recipe, regions: Regions=regionsFor(art,recipe)) {
  const pitch=spec(recipe.pair[recipe.mode==='small'?0:1],recipe.profile).pitchMm;
  const visible=visibleBounds(art);
  // A component's background also contains any nested paint (an inner
  // contour, or a differently coloured disk). Do not protect that paint
  // as empty space merely because it was analysed on a separate mask.
  function allPaint() {
    const mask=emptyMask(art.grid);
    for (const layer of art.layers) if (layer.role==='stones') {
      for (let k=0;k<mask.data.length;k++) if (layer.mask.data[k]) mask.data[k]=1;
    }
    return buildRegionField(mask);
  }
  const whole=regions.length>1 && regions.some(r=>r.part.holes.length) ? allPaint() : undefined;
  const parts=regions.map(({part,colour},i)=>{
    const {field,peak}=part;
    const source=art.placedShapes?.filter(s=>s.stroke===colour || s.fill===colour);
    const stroke=source?.length && source.every(s=>s.stroke===colour && !s.fill);
    let deep=0;
    for(const depth of field.sdf) if (depth>=pitch) deep++;
    const fraction=deep*field.cell**2/peak.area;
    const role:Role=stroke || fraction<.05 || peak.radius<pitch ? 'line' :
      fraction>=.18 && peak.radius>=1.5*pitch ? 'filled' : 'uncertain';
    const holes=part.holes.flatMap(({x,y,radius})=>{
      const free=whole?Math.min(radius,-sampleField(whole,x,y)-whole.cell):radius;
      return free>0?[{x,y,radius:free}]:[];
    });
    return {id:'hybrid-'+i, colour, role, holes};
  });
  const roles=new Set(parts.map(p=>p.role));
  const role:Role=roles.size===1?parts[0]!.role:'uncertain';
  const reason=!visible?'empty':!parts.length?'budget':roles.size>1?'mixed':
    role==='line'?'stroke':role==='filled'?'mass':'ambiguous';
  return {role,parts,visible,reason} as const;
}

type IntentParts=ReturnType<typeof protectedIntent>['parts'];

/** Rebind source openings to the actual base rows, whose IDs differ across
 * generators. Never assign a silhouette opening to a borrowed ink detail.
 * The proposed radius must also fit the selected stone diameters. */
export function protectedParts(parts: IntentParts, regions: Regions, stones: Stone[]): IntentParts {
  const openingCount=parts.reduce((n,p)=>n+p.holes.length,0);
  const withinBudget=openingCount*stones.length<=6000000;
  const sizes=new Map(stones.map(s=>[s.stoneSize,spec(s.stoneSize).visible/2]));
  return parts.map((part,i)=>{
    const region=regions[i];
    if (!region || region.colour!==part.colour) return {...part,holes:[]};
    const votes=new Map<string,number>();
    for (const s of stones) {
      if (s.metadata?.hybridSource==='ink' || s.metadata?.layerColour!==part.colour ||
          sampleField(region.part.field,s.center.x,s.center.y)<=0) continue;
      const key=String(s.metadata.partId??'1');
      votes.set(key,(votes.get(key)??0)+1);
    }
    const owner=Array.from(votes).sort((a,b)=>b[1]-a[1])[0];
    if (!owner || !withinBudget) return {...part,id:owner?.[0]??part.id,holes:[]};
    const holes=part.holes.flatMap(h=>{
      let radius=h.radius;
      for (const s of stones) radius=Math.min(radius,dist(h,s.center)-sizes.get(s.stoneSize)!-.001);
      return radius>0?[{...h,radius}]:[];
    });
    return {...part,id:owner[0],holes};
  });
}

type Refusal='registration'|'layers'|'locked'|'stock'|'empty'|'partial'|'loss'|'collision'|'budget';
type Transfer={stones: Stone[]; changed: boolean; reason: Refusal|'transferred'};

/**
 * The silhouette owns the outer row and edges of all openings. A registered
 * ink reading may donate complete interior components. Never trim a donor
 * to fit the seam. If even one component fails, preserve the original.
 */
export function transferDetails(art: ArtworkLayers, recipe: Recipe, base: Stone[], dark: ArtworkLayers,
                                details: Stone[], inkRegions?: Regions): Transfer {
  const keep=(reason:Refusal):Transfer=>({stones:base,changed:false,reason});
  if (!base.length || !details.length) return keep('empty');
  if (!registeredArtwork(art,dark)) return keep('registration');
  const layer=art.layers[0], ink=dark.layers[0];
  if (art.layers.length!==1 || dark.layers.length!==1 || layer?.role!=='stones' ||
      ink?.role!=='stones' || layer.colour!==ink.colour) return keep('layers');
  if (base.some(s=>s.metadata?.locked || s.metadata?.protectedPair)) return keep('locked');
  const all=[...base,...details];
  const colour=base[0]!.metadata?.stoneColour??layer.colour;
  if (all.some(s=>s.metadata?.layerColour!==layer.colour || (s.metadata.stoneColour??layer.colour)!==colour))
    return keep('layers');
  const stock=recipe.pair.map(id=>spec(id,recipe.profile));
  if (all.some(s=>{
    const size=stock.find(k=>k.id===s.stoneSize);
    return !size || s.holeDiameterMm!==size.holeDiameterMm || !Number.isFinite(s.center.x+s.center.y) ||
      (recipe.mode==='large' && size!==stock[1]) || (recipe.mode==='small' && size!==stock[0]);
  })) return keep('stock');
  if (art.grid.cols*art.grid.rows>6000000) return keep('budget');
  const field=buildRegionField(layer.mask);
  const depth=({center:p}:Stone)=>sampleField(field,p.x,p.y);
  if (all.some(s=>depth(s)<=0)) return keep('registration');
  const pitch=stock[recipe.mode==='small'?0:1]!.pitchMm;
  const rim=(s:Stone)=>depth(s)<.85*pitch;
  const fixed=base.filter(rim), displaced=base.filter(s=>!rim(s)), incoming=details.filter(s=>!rim(s));
  if (!fixed.length || !incoming.length) return keep('empty');
  if (incoming.length<displaced.length) return keep('loss');
  if (displaced.length*incoming.length>6000000) return keep('budget');
  // Do not accept a denser replacement elsewhere as compensation for a lost feature.
  if (displaced.some(s=>!incoming.some(d=>s.stoneSize===d.stoneSize && dist(s.center,d.center)<.75*pitch)))
    return keep('loss');
  const groups=inkRegions??regionsFor(dark,recipe);
  if (!groups.length) return keep('budget');
  const owned=new Set<Stone>();
  const rowSides=new Map<string | number,boolean>();
  for (const {part} of groups) {
    const donors=details.filter(s=>sampleField(part.field,s.center.x,s.center.y)>0);
    if (!donors.length || (donors.some(rim) && !donors.every(rim))) return keep('partial');
    // A neighbouring, parallel stroke must not supply the missing evidence
    // for a point that was already on this precise ink component.
    if (displaced.some(s=>sampleField(part.field,s.center.x,s.center.y)>0 &&
        !donors.some(d=>!rim(d) && dist(s.center,d.center)<.75*pitch))) return keep('loss');
    for (const s of donors) {
      owned.add(s);
      const row=s.metadata?.rowId ?? s.metadata?.partId;
      if (typeof row==='string' || typeof row==='number') {
        if (rowSides.has(row) && rowSides.get(row)!==rim(s)) return keep('partial');
        rowSides.set(row,rim(s));
      }
    }
  }
  if (owned.size!==details.length) return keep('partial');
  const donated=incoming.map(s=>({...s,id:'ink-'+s.id,metadata:{...s.metadata,hybridSource:'ink'}}));
  const stones=[...fixed,...donated];
  if (new Set(stones.map(s=>s.id)).size!==stones.length) return keep('partial');
  if (recipe.mode==='both' && new Set(stones.map(s=>s.stoneSize)).size!==2) return keep('stock');
  if (minimumHoleGap(stones)<getMinimumEdgeSpacingMm(recipe.profile)) return keep('collision');
  return {stones,changed:true,reason:'transferred'};
}
