import { repairRows } from '@/src/lib/rhinestone-engine/artwork/rowRepair';
import { activePaint, allColours, jointColours } from '@/src/lib/rhinestone-engine/artwork/colourRows';
import { assertStock, usesStock } from '@/src/lib/rhinestone-engine/artwork/stockPolicy';
import { rimFill } from '@/src/lib/rhinestone-engine/artwork/rimFill';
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
export type Probe = { rows?:Omit<ReturnType<typeof repairRows>,'stones'>; rim?:ReturnType<typeof rimFill>['report']; colourPlan?:string; missingPaint?:boolean; extraInk?:boolean; role:string; decision:string; recovered:boolean; reason:string; unavailable:string[]; mask:string;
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
  const palette=activePaint(art);
  const multi=palette.length>1;
  const existingInk=palette.find(l=>[1,3,5].every(i=>parseInt(l.colour.slice(i,i+2),16)<105));
  const readInk=source.type==='raster' && !source.invert && art.layers.every(l=>l.role==='stones');
  const ink=readInk&&(mono||multi)?illustrationInk(sampleRaster(source.image)):undefined;
  const extraInk=multi&&!!ink&&!existingInk;
  let dark:ArtworkLayers|undefined;
  if (ink && source.type==='raster' && (!extraInk||review)) {
    const candidate=await sizeLayers({...source,image:ink,colours:1},true,true,true);
    if(candidate.layers.length===1 && registeredArtwork(art,candidate)) {
      candidate.layers[0]!.colour=mono?layer.colour:existingInk?.colour??'#12121d';
      dark=candidate;
    } else unavailable.push('registration');
  }
  const frame={width:source.widthMm,height:source.type==='raster'?
    source.heightMm??source.widthMm*source.image.heightPx/source.image.widthPx:intent.visible.height};
  const dotsSvg=source.type==='svg'?vectorDots(art,recipe):undefined;
  const wantsFill=intent.role==='filled' && !(mono&&ink) && !dotsSvg;
  const curves=wantsFill&&!multi&&!review?undefined:await tryPlan(art,'curves');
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
  const current=dotChoice || (mix && selected[mix.shape]) || (wantsFill?fill:line) || fill || detail;
  const colours=multi&&!dotChoice?jointColours(art,recipe,mix?.stones??current?.template.stones??[]):undefined;
  const anchors=multi&&dark&&inkChoice?inkChoice.template.stones.map(s=>({...s,id:'ink-'+s.id,metadata:{...s.metadata,locked:true,
    partId:'ink-'+s.metadata?.partId,protectedSource:'ink'}})):undefined;
  const contour=anchors&&dark?jointColours({...art,layers:[...art.layers.filter(l=>l!==existingInk),...dark.layers]},
    recipe,[],anchors).contour:undefined;
  // A new ink colour is a separate, explicitly chosen alternative. When no
  // full base exists, keep the already requested ink as an unbroken row.
  const joint=!extraInk&&!current&&contour?contour:colours?.best;
  function painted(stones:RhinestoneTemplate['stones']):Choice{
    const small=stones.filter(s=>s.stoneSize===pair[0]).length;
    return {template:{name:recipe.name,id:'colour-rows',unit:'mm',stones},counts:{small,large:stones.length-small}};
  }
  const base=current??(joint?painted(joint.stones):undefined);
  if (!base && mode==='both') assertStock(recipe,[]);
  if (!base && multi) throw Error('COLOURS_UNAVAILABLE');
  if (!base) throw Error('SIZE_UNAVAILABLE');
  const transferred=mono && dark && inkChoice && mix ? transferDetails(art,recipe,mix.stones,dark,inkChoice.template.stones):undefined;
  let decision:string=transferred?.changed?'ink':mix?.pairMethod?'pair':wantsFill?'filled':'combined';
  let stones=transferred?.changed?transferred.stones:mix?.stones??base.template.stones;
  let chosen=base;
  if (dotsSvg) {
    decision='dots';
    stones=dotsSvg;
  } else if(joint){
    stones=joint.stones;
    if(joint.strategy!=='original')chosen=painted(stones);
    decision='colours';
  } else if (wantsFill) {
    if(!fill&&mode==='both')assertStock(recipe,[]);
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
  if(multi&&!allColours(art,stones))throw Error('COLOURS_UNAVAILABLE');
  const rim=decision==='filled'&&!multi?rimFill(art,recipe,stones):undefined;
  if(rim)stones=rim.stones;
  const row=decision==='combined'&&intent.role==='line'&&!multi?repairRows(art,recipe,stones,regions):undefined;
  if(row)stones=row.stones;
  assertStock(recipe,stones);
  const probe:Probe={rows:row?.repairs.length?{repairs:row.repairs,globalGapMm:row.globalGapMm}:undefined, rim:rim?.report,colourPlan:joint?.strategy,
    missingPaint:source.type==='raster' && (source.colours??1)>art.layers.length,
    extraInk,
    role:intent.role,decision,recovered,unavailable,frame,visible:intent.visible,
    reason:transferred?.reason??(ink&&!dark?'registration':intent.reason),
    mask:recovered||intent.role==='uncertain'||(mono&&ink)?previewMask(art):''};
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
    if(colours?.meet)proposals.meet=painted(colours.meet.stones);
    if(colours?.dominant)proposals.dominant=painted(colours.dominant.stones);
    if(contour)proposals[extraInk?'contour':'inkLine']=painted(contour.stones);
    else if(anchors)unavailable.push('contour');
    const detailsOption=mono?inkChoice??detail:detail;
    if(detailsOption) proposals.details=detailsOption;
    const previous=combineRows(art,recipe,candidates,regions);
    if(previous && !recovered) proposals.combined={...selected[previous.shape]!,template:{
      ...selected[previous.shape]!.template,stones:previous.stones}};
  }
  // Non-default options also carry their own row provenance through a local swap.
  for(const [name,value] of Object.entries(proposals)) {
    if(!usesStock(recipe,value.template.stones)||(multi&&!allColours(art,value.template.stones))){
      delete proposals[name];continue;
    }
    if(name!=='original' && name!=='outline') proposals[name]={...value,template:{...value.template,
      stones:taggedRows(value.template.stones,name)}};
  }
  const sourcePlan=decision==='filled'?area:mix?{curves,area,focus}[mix.shape]:curves;
  const warnings=[...art.warnings,...(sourcePlan?.warnings??[])];
  return {auto:choice, required:mode==='both'?choice:undefined, alternatives:{
    small:mode==='small'?choice:undefined,large:mode==='large'?choice:undefined},proposals,
    parts,spaces:[],landmarks:[],ranking:[],warnings:[...new Set(warnings)],probe};
}
