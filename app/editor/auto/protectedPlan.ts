import type { ArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { combineRows, hybridRegions } from '@/src/lib/rhinestone-engine/artwork/hybridRows';
import { protectedIntent, protectedParts, registeredArtwork, transferDetails } from '@/src/lib/rhinestone-engine/artwork/protectedArtwork';
import { protectedPairs } from '@/src/lib/rhinestone-engine/artwork/protectedPairs';
import { previewMask, taggedRows, vectorDots } from '@/src/lib/rhinestone-engine/artwork/protectedFrame';
import { detectDots, pointPlan } from '@/src/lib/rhinestone-engine/artwork/sourceDots';
import { illustrationInk } from '@/src/lib/rhinestone-engine/artwork/featureDetails';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Point, RhinestoneTemplate } from '@/src/lib/rhinestone-engine/types';
import { sampleRaster, sizeLayers, type SizeSource } from '../sizeComparison';
import type { SourcePlan } from './compute';

type Choice = { template:RhinestoneTemplate; focus?:Point; counts:{small:number;large:number}; branchLoss?:Point & {widthMm:number} };
type Method = 'curves'|'area'|'focus';
type Evaluate = (art:ArtworkLayers, method:Method)=>Promise<SourcePlan>;
export type Probe = { role:string; decision:string; recovered:boolean; reason:string; unavailable:string[]; mask:string;
  visible:ReturnType<typeof protectedIntent>['visible']; frame:{width:number;height:number}; };
export function stockChoice(p: SourcePlan | undefined, mode: Recipe['mode']) {
  return mode==='auto'?p?.auto:mode==='both'?p?.required:p?.alternatives[mode];
}

export async function protectedPlan(source:SizeSource, recipe:Recipe, art:ArtworkLayers, recovered:boolean,
    evaluate:Evaluate, review:boolean) {
  const {mode,pair}=recipe;
  const unavailable:string[]=[];
  async function tryPlan(a:ArtworkLayers,method:Method,name:string=method) {
    try {
      const plan=await evaluate(a,method);
      if (!stockChoice(plan,mode)) unavailable.push(name);
      return plan;
    } catch (e) {
      if (!(e instanceof Error) || !/Too many parts|Component analysis budget exceeded|Size comparison exceeds/.test(e.message)) throw e;
      unavailable.push(name);
    }
  }
  let regions:ReturnType<typeof hybridRegions>;
  try { regions=hybridRegions(art,recipe); }
  catch(e) {
    if (!(e instanceof Error) || !e.message.includes('Component analysis budget exceeded')) throw e;
    regions=[];
  }
  const intent=protectedIntent(art,recipe,regions);
  if (!intent.visible) throw Error('EMPTY_PROTECTED_MASK');
  const layer=art.layers[0]!;
  const mono=source.type==='raster' && !source.invert && (source.colours??1)===1 &&
    art.layers.length===1 && layer.role==='stones';
  const ink=mono ? illustrationInk(sampleRaster(source.image)) : undefined;
  let dark:ArtworkLayers|undefined;
  if (ink && source.type==='raster') {
    const candidate=await sizeLayers({...source,image:ink},true,true,true);
    if(candidate.layers.length===1 && registeredArtwork(art,candidate)) {
      candidate.layers[0]!.colour=layer.colour;
      dark=candidate;
    } else unavailable.push('registration');
  }
  const frame={width:source.widthMm,height:source.type==='raster'?
    source.heightMm??source.widthMm*source.image.heightPx/source.image.widthPx:intent.visible.height};
  const dotsSvg=source.type==='svg'?vectorDots(art,recipe):undefined;
  const wantsFill=intent.role==='filled' && !ink && !dotsSvg;
  const curves=await tryPlan(art,'curves');
  const area=await tryPlan(art,'area');
  // Omit expensive secondary candidates on the main canvas for unambiguous solid fields.
  const focus=(!wantsFill||review)?await tryPlan(art,'focus'):undefined;
  const details=dark?await tryPlan(dark,'focus','ink'):undefined;
  const line=stockChoice(curves,mode), fill=stockChoice(area,mode), detail=stockChoice(focus,mode);
  const inkChoice=stockChoice(details,mode);
  const candidates={curves:line?.template.stones,area:fill?.template.stones,focus:detail?.template.stones};
  const mix=wantsFill ? undefined : protectedPairs(art,recipe,candidates,regions);
  const selected={curves:line,area:fill,focus:detail};
  const dotChoice:Choice | undefined=dotsSvg && {
    template:{name:recipe.name,id:'source-dots',unit:'mm',stones:dotsSvg},
    counts:{small:mode==='small'?dotsSvg.length:0,large:mode==='large'?dotsSvg.length:0}};
  const base=dotChoice || (mix && selected[mix.shape]) || line || fill || detail;
  if (!base) throw Error('SIZE_UNAVAILABLE');
  const transferred=dark && inkChoice && mix ? transferDetails(art,recipe,mix.stones,dark,inkChoice.template.stones):undefined;
  let decision:string=transferred?.changed?'ink':mix?.pairMethod?'pair':wantsFill?'filled':'combined';
  let stones=transferred?.changed?transferred.stones:mix?.stones??base.template.stones;
  let chosen=base;
  if (dotsSvg) {
    decision='dots';
    stones=dotsSvg;
  } else if (wantsFill) {
    if (!fill) throw Error('PROTECTED_FILL_UNAVAILABLE');
    chosen=fill;
    stones=fill.template.stones;
    decision='filled';
  }
  // Existing isolated dots are already a layout. Only accept a complete, unambiguous
  // single-stock reading in the original aspect ratio. Never scale the hole itself.
  if (mono && source.type==='raster' && !source.heightMm && (mode==='small'||mode==='large')) {
    const dots=detectDots(source.image);
    if(!dots.rejected && dots.points.length>=6 && dots.points.length===regions.length) {
      const plan=pointPlan(dots,recipe.width,pair[mode==='small'?0:1]);
      if(!plan.stones.length) throw Error('SIZE_UNAVAILABLE');
      stones=plan.stones.map(s=>({...s,metadata:{...s.metadata,layerColour:layer.colour,stoneColour:layer.colour,locked:true}}));
      decision='dots';
    }
  }
  const probe:Probe={role:intent.role,decision,recovered,unavailable,frame,visible:intent.visible,
    reason:transferred?.reason??(ink&&!dark?'registration':intent.reason),
    mask:recovered||intent.role==='uncertain'||ink?previewMask(art):''};
  const origin=decision==='filled'?'area':decision==='dots'?'dots':mix?.shape??'curves';
  const count=stones.filter(s=>s.stoneSize===pair[0]).length;
  const parts=protectedParts(intent.parts,regions,stones);
  const choice:Choice={...chosen,counts:{small:count,large:stones.length-count},template:{
    ...chosen.template,stones:taggedRows(stones,origin),metadata:{...chosen.template.metadata,
      generatedBy:'protected',protectedDecision:decision,protectedProbe:JSON.stringify(probe),
      protectedParts:JSON.stringify(parts.map(p=>[p.id,p.role,p.colour,p.holes.length])),
      protectedFrame:JSON.stringify({grid:art.grid,scale:art.scale})}}};
  const proposals:Record<string,Choice>={};
  if(review) {
    if(line&&!recovered) proposals.original=line;
    if(line&&recovered) proposals.outline=line;
    if(fill) proposals.filled=fill;
    const detailsOption=inkChoice??detail;
    if(detailsOption) proposals.details=detailsOption;
    const previous=combineRows(art,recipe,candidates,regions);
    if(previous && !recovered) proposals.combined={...selected[previous.shape]!,template:{
      ...selected[previous.shape]!.template,stones:previous.stones}};
  }
  // Non-default options also carry their own row provenance through a local swap.
  for(const [name,value] of Object.entries(proposals)) {
    if(name!=='original' && name!=='outline') proposals[name]={...value,template:{...value.template,
      stones:taggedRows(value.template.stones,name)}};
  }
  const sourcePlan=decision==='filled'?area:mix?{curves,area,focus}[mix.shape]:curves;
  const warnings=[...art.warnings,...(sourcePlan?.warnings??[])];
  return {auto:choice, required:mode==='both'?choice:undefined, alternatives:{
    small:mode==='small'?choice:undefined,large:mode==='large'?choice:undefined},proposals,
    parts,spaces:[],landmarks:[],ranking:[],warnings:[...new Set(warnings)],probe};
}
