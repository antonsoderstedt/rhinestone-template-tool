import { protectedPlan, type Probe } from './protectedPlan';
import { combineRows, hybridRegions } from '@/src/lib/rhinestone-engine/artwork/hybridRows';
import { createRhinestoneTemplate } from '@/src/lib/rhinestone-engine/template/createTemplate';
import { fitGenerated, applyHoleValues } from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import { illustrationInk, inkNotice } from '@/src/lib/rhinestone-engine/artwork/featureDetails';
import { defaultVisualGap } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { heartPlan, isHeartPattern } from '@/src/lib/rhinestone-engine/artwork/heartRows';
import { galleryShapeId, isGalleryHeart } from '../../lib/artworkShapes';
import type { SvgToolState } from '../EditorState';
import { recolourLocked } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { uploadGuides } from '@/src/lib/rhinestone-engine/artwork/uploadGuides';
import { motifPlan } from '@/src/lib/rhinestone-engine/artwork/motifPlan';
import { sampleRaster, sizeLayers, compareSizes, type SizeSource } from '../sizeComparison';
import { generateAndResolveTemplate } from '../generateAndResolveTemplate';
import { createArtworkTemplate } from '@/src/lib/rhinestone-engine/artwork/artworkTemplate';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { autoProject, checkRecipe, type AutoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

export function interpretArtwork({ autoRows }: Recipe) {
  return autoRows === 'interpret' || autoRows === 'weight' || autoRows === 'focus';
}

export function recoverSilhouette(recipe: Recipe) {
  return interpretArtwork(recipe) || recipe.autoRows === 'shape' || recipe.autoRows === 'regions' ||
    recipe.autoRows === 'continuous' || recipe.autoRows === 'flowing' ||
    recipe.autoRows === 'density' || recipe.autoRows === 'fitted';
}

async function decode(r: Recipe): Promise<SizeSource> {
  const widthMm = r.width;
  if (!r.source.startsWith('data:')) return { type: 'svg', svg: r.source, widthMm };
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(r.source)) throw Error('Använd PNG, JPG eller WebP.');
  const binary = atob(r.source.slice(r.source.indexOf(',') + 1));
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(binary, c => c.charCodeAt(0))]));
  try {
    const { width: w, height: h } = bitmap;
    if (w * h > 24000000) throw Error('Bilden är större än 24 megapixlar.');
    const input = new OffscreenCanvas(w, h).getContext('2d')!;
    input.drawImage(bitmap, 0, 0);
    return { type: 'raster', widthMm, image: { widthPx: w, heightPx: h, rgba: input.getImageData(0, 0, w, h).data } };
  } finally { bitmap.close(); }
}
export type Result = { probe?:Probe; ranking?: Awaited<ReturnType<typeof compareSizes>>['ranking']; spaces: Awaited<ReturnType<typeof compareSizes>>['spaces']; landmarks: Awaited<ReturnType<typeof compareSizes>>['landmarks']; choices: Record<string, AutoProject>; warnings: string[]; reference: AutoProject; elapsed: number };
export type UploadSettings = Pick<SvgToolState, 'imageThreshold' | 'imageColorCount' | 'imageInvert' | 'imageDetail' |
  'layerRoles' | 'layerStoneColours' | 'preserveAspectRatio' | 'targetHeightMm'>;

export function rasterOptions(tool: UploadSettings) {
  return { heightMm: tool.preserveAspectRatio ? undefined : tool.targetHeightMm || undefined, colours: tool.imageColorCount,
    threshold: tool.imageThreshold, invert: tool.imageInvert, detail: tool.imageDetail };
}

export type Request = Recipe & { settings?: UploadSettings; comparison?: 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N' };
// The normal editor and the comparison studio must use the same release settings.
function singlePlan(artwork: Awaited<ReturnType<typeof sizeLayers>>, recipe: Recipe, comparison?: Request['comparison'], donor = false) {
  if (!comparison && isHeartPattern(recipe.autoRows)) {
    if (!isGalleryHeart(recipe.source)) throw Error('HEART_UNAVAILABLE');
    return heartPlan(artwork, recipe, recipe.autoRows);
  }
  if (!comparison && galleryShapeId(recipe.source)) return motifPlan(artwork, recipe);
  if (!comparison && recipe.autoRows === 'curves') return motifPlan(artwork, recipe, uploadGuides(artwork, recipe));
  const [small, large] = recipe.pair;
  const guided = comparison !== 'F';
  const structure = !comparison || ['J', 'K', 'L', 'M', 'N'].includes(comparison);
  return compareSizes({
    donorStock: donor && recipe.mode !== 'auto' ? recipe.mode : undefined,
    focusDetails: !comparison && recipe.autoRows === 'focus',
    lineWeight: !comparison && (recipe.autoRows === 'weight' || recipe.autoRows === 'focus'),
    interpret: !comparison && interpretArtwork(recipe),
    fitted: !comparison && (recipe.autoRows === 'fitted' || interpretArtwork(recipe)),
    visualGapMm: !comparison && (recipe.autoRows === 'density' || recipe.autoRows === 'fitted' || interpretArtwork(recipe)) ? Number(recipe.visualGap ?? defaultVisualGap) : undefined,
    flowing: !comparison && recipe.autoRows === 'flowing',
    continuous: !comparison && recipe.autoRows === 'continuous',
    regional: !comparison && recipe.autoRows === 'regions',
    shapeAware: !comparison && recipe.autoRows === 'shape',
    adaptive: !comparison && recipe.autoRows === 'adaptive', guided, compose: guided && comparison !== 'G',
    balanceRows: structure || comparison === 'I', structure, design: recipe.design, character: !comparison || comparison === 'L' || comparison === 'M' || comparison === 'N',
    scene: !comparison || comparison === 'M' || comparison === 'N', portfolio: !comparison || comparison === 'N', rowPlan: !comparison,
    artwork, small, large, profile: recipe.profile });
}

export type SourcePlan = Awaited<ReturnType<typeof singlePlan>>;

// Every candidate sees the same visible paint, scale and layer roles. In particular
// never transfer coordinates from a separately cropped or re-thresholded image.
export async function planArtwork(artwork: Awaited<ReturnType<typeof sizeLayers>>, recipe: Recipe, comparison?: Request['comparison']) {
  if (comparison || recipe.autoRows!=='hybrid' || galleryShapeId(recipe.source)) return singlePlan(artwork,recipe,comparison);
  const curves=await singlePlan(artwork,{...recipe,autoRows:'curves'});
  const warnings=[...artwork.warnings];
  async function alternative(autoRows:'area'|'focus') {
    try { return await singlePlan(artwork,{...recipe,autoRows}); }
    catch (e) {
      if (!(e instanceof Error) || !/Too many parts|Component analysis budget exceeded|Size comparison exceeds/.test(e.message)) throw e;
      warnings.push('Some methods exceeded the artwork analysis limit.');
    }
  }
  let regions:ReturnType<typeof hybridRegions>;
  try { regions=hybridRegions(artwork,recipe); }
  catch(e) {
    if (!(e instanceof Error) || !e.message.includes('Component analysis budget exceeded')) throw e;
    regions=[];
  }
  if (!regions.length) return {...curves,warnings:[...curves.warnings,'Some methods exceeded the artwork analysis limit.']};
  const plans = {curves,area:await alternative('area'),focus:await alternative('focus')};
  function compose(mode:Recipe['mode']){
    function choice(p?:SourcePlan){
      return mode==='auto'?p?.auto:mode==='both'?p?.required:p?.alternatives[mode];
    }
    const selected={curves:choice(plans.curves),area:choice(plans.area),focus:choice(plans.focus)};
    const mixed=combineRows(artwork,{...recipe,mode},{
      curves:selected.curves?.template.stones, area:selected.area?.template.stones, focus:selected.focus?.template.stones
    },regions);
    if (!mixed) return;
    const base=selected[mixed.shape]!;
    if (mode===recipe.mode) warnings.push(...(plans[mixed.shape]?.warnings??[]));
    const n=mixed.stones.filter(s=>s.stoneSize===recipe.pair[0]).length;
    const template=createRhinestoneTemplate({id:'hybrid',name:recipe.name,stones:mixed.stones,
      metadata:{...base.template.metadata,generatedBy:'hybrid',hybridShape:mixed.shape,hybridChanges:mixed.changes}});
    return {template,counts:{small:n,large:mixed.stones.length-n},focus:base.focus,
      branchLoss:'branchLoss' in base?base.branchLoss:undefined};
  }
  const alternatives={small:compose('small'),large:compose('large')};
  const required=compose('both');
  const auto=compose('auto')??required??alternatives.large??alternatives.small;
  const parts=regions.map(({part},i)=>({id:'hybrid-'+i,holes:part.holes,role:part.role}));
  return {...curves,auto,required,alternatives,parts,warnings:[...new Set(warnings)]};
}

// Keep the editor and comparison on the same mask. A single-colour outline
// pass must satisfy the actual requested stock before replacing the fill.
export async function preparePlan(source: SizeSource, recipe: Recipe,
  settings?: Pick<UploadSettings,'layerRoles'>, comparison?: Request['comparison'], review=false) {
  const trial=!comparison && recipe.autoRows==='protected';
  let artwork = await sizeLayers(source, comparison !== 'F', !comparison && recoverSilhouette(recipe),
    !comparison && interpretArtwork(recipe));
  const recovered=trial && source.type==='raster' && !artwork.layers.length;
  if (recovered) artwork=await sizeLayers(source,true,!source.invert,false,!!source.invert);
  for (const layer of artwork.layers) {
    const role = settings?.layerRoles?.[layer.colour];
    if (role) layer.role = role;
  }
  if (trial) {
    const result=await protectedPlan(source,recipe,artwork,recovered,
      async (art,autoRows)=>singlePlan(art,{...recipe,autoRows},undefined,true),review);
    return {artwork,result};
  }
  if (!comparison && recipe.autoRows === 'focus' && source.type === 'raster' && !source.invert &&
      (source.colours ?? 1) === 1 && artwork.layers.length === 1 && artwork.layers[0]!.role === 'stones') {
    const image = illustrationInk(sampleRaster(source.image));
    if (image) {
      const outlines = await sizeLayers({ ...source, image },true,true,true);
      if (outlines.layers.length === 1) {
        outlines.layers[0]!.colour = artwork.layers[0]!.colour;
        outlines.warnings.unshift(inkNotice);
        try {
          const result = await planArtwork(outlines,recipe);
          const chosen = recipe.mode==='both' ? result.required : recipe.mode==='auto' ?
            result.auto : result.alternatives[recipe.mode];
          if (chosen) return { artwork:outlines, result };
        } catch (error) {
          if (!(error instanceof Error) || !/Too many parts|Component analysis budget exceeded/.test(error.message)) throw error;
        }
      }
    }
  }
  return { artwork, result:await planArtwork(artwork,recipe,comparison) };
}

export async function compute({ comparison, design, settings, ...sourceRecipe }: Request): Promise<Result> {
  const recipe: Recipe = comparison && comparison !== 'K' && comparison !== 'L' && comparison !== 'M' && comparison !== 'N' ? sourceRecipe : { ...sourceRecipe, design: design ?? 'balanced' };
  const t = performance.now();
  checkRecipe(recipe);
  if (!recipe.source || recipe.source.length > 24000000 || recipe.width > 1000) throw Error('Kontrollera filen och välj en bredd upp till 1 000 mm.');
  const source = await decode(recipe);
  const { artwork, result } = await preparePlan(source.type === 'raster' && settings ?
    { ...source, ...rasterOptions(settings) } : source, recipe, settings, comparison, true);
  const [small, large] = recipe.pair;
  const holes = result.parts.flatMap(p => p.holes.filter(h => h.radius > 0).map(h => ({ ...h, part: p.id })));
  const measurements = new Map(Object.entries(recipe.measurements ?? {}));
  function measured(template: import('@/src/lib/rhinestone-engine/types').RhinestoneTemplate){
    const stones=applyHoleValues(template.stones,measurements);
    return stones===template.stones?stones:fitGenerated({...template,stones}).stones;
  }
  const warnings=[...result.warnings];
  const choices: Record<string, AutoProject> = {};
  const protectedMode='probe' in result;
  for (const [name, v] of Object.entries({ auto: result.auto, required: result.required, ...result.alternatives, ...result.proposals })) {
    if (!v) continue;
    if('branchLoss' in v && v.branchLoss && name===(recipe.mode==='both'?'required':recipe.mode)){
      const loss=v.branchLoss;
      warnings.push('En gren saknas vid '+loss.x.toFixed(1)+', '+loss.y.toFixed(1)+' mm. Öka bredden eller välj mindre stenar.');
    }
    const template = settings ? recolourLocked(v.template, settings.layerStoneColours) : v.template;
    const method=protectedMode && (name==='auto'||name==='small'||name==='large'||name==='required')?'protected':name;
    choices[name] = autoProject(recipe, measured(template), method, v.focus, holes);
  }
  if (!result.auto) throw Error(result.warnings.find(w => w.startsWith('Ett helt färglager')) ?? 'Ingen giltig placering hittades. Prova större bredd eller mindre stenar.');
  if ('probe' in result) {
    const selected=choices[recipe.mode==='both'?'required':recipe.mode];
    if (!selected) throw Error('SIZE_UNAVAILABLE');
    const reference=choices.original??choices.outline??selected;
    return {choices,reference,probe:result.probe,spaces:[],landmarks:[],warnings,elapsed:performance.now()-t};
  }
  const before = createArtworkTemplate({
    id: 'reference', name: 'Referens', look: 'solid', stoneSize: recipe.mode === 'small' ? small : large, edgeStoneSize: recipe.mode === 'large' ? large : small,
    widthMm: recipe.width, densityPreset: 'standard', ...(source.type === 'svg' ? { shapes: importSvgArtwork(source.svg).shapes } : { layers: artwork })
  });
  const resolved = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => before.template });
  const reference = autoProject(recipe, resolved.template?measured(resolved.template):[], 'legacy');
  return { choices, reference, ranking: result.ranking, spaces: result.spaces, landmarks: result.landmarks, warnings, elapsed: performance.now() - t };
}
