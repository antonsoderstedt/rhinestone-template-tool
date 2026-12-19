import type { Stone, StoneSizeId, Point } from '../types/index';
import { visualGaps, autoRows, parseRhinestoneProject, type SavedStone } from './projectFormat';
import { spec } from '../artwork/sizeQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';
import { createRhinestoneTemplate } from '../template/createTemplate';

export type Recipe = { measurements?: Partial<Record<StoneSizeId,number>>; visualGap?: typeof visualGaps[number]; autoRows?: typeof autoRows[number]; design?: import('../artwork/design').Design; name: string; source: string; width: number; pair: [StoneSizeId, StoneSizeId]; mode: 'auto' | 'both' | 'small' | 'large'; profile: string };
export type Lock = 'row' | 'stone' | 'part' | 'colour' | 'rest';
export type Opening = Point & { radius: number; part: string };
export interface AutoProject {
  schemaVersion: 2; engine: 'auto-e1'; recipe: Recipe; stones: Stone[]; method: string;
  geometry: string[]; colours: string[]; openings: Opening[]; edits: string[];
  focus?: Point; legacy?: string; candidateHoles: Opening[];
}
export const partOf = (s: Stone) => String(s.metadata?.partId ?? '1');
export const colourOf = (s: Stone) => String(s.metadata?.stoneColour ?? s.metadata?.layerColour ?? '#ffffff').toLowerCase();
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function autoProject(recipe: Recipe, stones: Stone[], method: string, focus?: Point, candidateHoles: Opening[] = []): AutoProject {
  return { schemaVersion: 2, engine: 'auto-e1', recipe, stones, method, geometry: [], colours: [], openings: [], edits: [], candidateHoles, ...(focus ? { focus } : {}) };
}
export function checkRecipe(r: Recipe) {
  if (r?.measurements && (typeof r.measurements !== 'object' || Object.entries(r.measurements).some(([size,d])=>
    !['SS6','SS8','SS10','SS12','SS16','SS20'].includes(size) || !Number.isFinite(d) || d <= 0))) throw Error('Ogiltigt hålmått.');
  if (!r || (r.visualGap !== undefined && !visualGaps.includes(r.visualGap)) || (r.autoRows !== undefined && !autoRows.includes(r.autoRows)) || (r.design !== undefined && !['balanced','elegant','coverage'].includes(r.design)) || typeof r.name !== 'string' || typeof r.source !== 'string' || !Number.isFinite(r.width) || r.width <= 0 ||
    r.profile !== 'magic-flock-cricut-maker' || !['auto', 'small', 'large', 'both'].includes(r.mode) || !Array.isArray(r.pair) || r.pair.length !== 2 ||
    r.pair.some(id => !['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'].includes(id)) ||
    spec(r.pair[0]).visible >= spec(r.pair[1]).visible) throw Error('Ogiltigt recept eller materialprofil.');
}
function checkFile(p: AutoProject) {
  if (p.schemaVersion !== 2 || p.engine !== 'auto-e1' || typeof p.method !== 'string' || !Array.isArray(p.stones) || !p.stones.length ||
    ![p.geometry, p.colours, p.edits].every(a => Array.isArray(a) && a.every(x => typeof x === 'string')) ||
    ![p.candidateHoles, p.openings].every(a => Array.isArray(a) && a.every(h => [h.x, h.y, h.radius].every(Number.isFinite) && h.radius > 0 && typeof h.part === 'string')) ||
    (p.focus && ![p.focus.x, p.focus.y].every(Number.isFinite)) || (p.legacy !== undefined && typeof p.legacy !== 'string')) throw Error('Projektet saknar en giltig fryst stenlista.');
  checkRecipe(p.recipe);
  createRhinestoneTemplate({ id: 'trial', name: 'PROV', stones: p.stones });
  const ids = new Set(p.stones.map(s => s.id));
  if ([...p.geometry, ...p.colours].some(id => !ids.has(id)) || p.stones.some(s => !/^#[0-9a-f]{6}$/.test(colourOf(s)) ||
    !Number.isFinite(s.holeDiameterMm) || !['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'].includes(s.stoneSize))) throw Error('Ogiltig färg, storlek eller låsning.');
}
export function assertValid(p: AutoProject) {
  checkFile(p);
  const { pair, mode, profile } = p.recipe;
  const sizes = new Set(p.stones.map(s => s.stoneSize));
  if ([...sizes].some(k => !pair.includes(k)) || (mode === 'both' && sizes.size !== 2) ||
    ((mode === 'small' || mode === 'large') && (sizes.size !== 1 || !sizes.has(pair[mode === 'small' ? 0 : 1])))) throw Error('Valet uppfyller inte storlekskravet.');
  const gap = getMinimumEdgeSpacingMm(profile);
  const measured = minimumHoleGap(p.stones);
  if (measured < gap) throw Error('För litet hålgap. Minst ' + gap + ' mm krävs.');
  const dimensions = new Map(pair.map(id => [id, spec(id, profile)]));
  for (const s of p.stones) {
    const k = dimensions.get(s.stoneSize)!;
    if (s.holeDiameterMm !== (p.recipe.measurements?.[s.stoneSize] ?? k.holeDiameterMm)) throw Error('Hålets diameter stämmer inte med profilen.');
    if (p.openings.some(h => dist(s.center, h) < h.radius + k.visible / 2)) throw Error('Stenen ' + s.id + ' går in i en skyddad öppning.');
  }
}
export function openProject(text: string): AutoProject {
  const raw = JSON.parse(text);
  if (raw?.schemaVersion === 2) { checkFile(raw); return raw; }
  const old = parseRhinestoneProject(text), gen = old.generatorState;
  const shapes: Stone[] = [];
  function append(stones: SavedStone[], group: string, x: number, y: number) {
    for (const s of stones) shapes.push({
      id: s.id, center: { x: x + s.x, y: y + s.y }, stoneSize: s.stoneSize, holeDiameterMm: s.holeDiameterMm,
      metadata: { partId: s.piece ?? group, stoneColour: s.stoneColour ?? old.designStoneColour ?? '#ffffff', ...s.autoMetadata }
    });
  }
  for (const part of old.parts ?? []) if (!part.hidden) append(part.stones, part.id, part.offsetX, part.offsetY);
  const frozen = old.editableState?.stones ?? (gen.generatorId === 'manual-editor' ? gen.stones : []);
  append(frozen, 'original', old.workingOffset?.x ?? 0, old.workingOffset?.y ?? 0);
  const src = gen.generatorId === 'svg-upload' ? gen : undefined;
  if (!shapes.length) throw Error('Version 1 saknar sparad stenlista. Öppna originalet i den vanliga editorn.');
  const ids = [...new Set(shapes.map(s => s.stoneSize))].sort((a, b) => spec(a).visible - spec(b).visible);
  const small = ids[0]!, large = ids.at(-1)!;
  const p = autoProject({
    name: old.projectName, source: src?.uploadedSvgText || src?.uploadedImageDataUrl || '', width: src?.targetWidthMm ?? Math.max(1, ...shapes.map(s => s.center.x)),
    pair: small !== large ? [small, large] : small === 'SS6' ? ['SS6', 'SS10'] : ['SS6', small], mode: 'auto', profile: 'magic-flock-cricut-maker'
  }, shapes, 'v1');
  p.legacy = text;
  checkFile(p);
  return p;
}

// A local row is a near-collinear triple. It must straddle the selected
// stone. Never use global y/x order to infer path neighbours.
function triple(p: AutoProject, s: Stone) {
  const pitch = spec(s.stoneSize).pitchMm;
  const near = p.stones.filter(t => t !== s && partOf(t) === partOf(s) && t.stoneSize === s.stoneSize && dist(t.center, s.center) < 1.65 * pitch);
  let best = Infinity, ends: Stone[] = [];
  for (const a of near) for (const b of near) {
    const sum = dist(a.center, s.center) + dist(b.center, s.center);
    const alignment = dist(a.center, b.center) / sum;
    const cost = (1 - alignment) * 10 + sum / pitch;
    if (alignment > .97 && cost < best) { best = cost; ends = [a, b]; }
  }
  if (!ends.length) throw Error('Välj en sten mitt på en jämn rad med två grannar.');
  return [ends[0]!, s, ends[1]!] as const;
}
export function protect(p: AutoProject, id: string, kind: Lock) {
  const s = p.stones.find(a => a.id === id)!;
  const list = kind === 'row' ? triple(p, s) : kind === 'stone' ? [s] : p.stones.filter(a => (partOf(s) === partOf(a)) !== (kind === 'rest'));
  const field = kind === 'colour' ? 'colours' : 'geometry';
  return { ...p, [field]: [...new Set([...p[field], ...list.map(t => t.id)])], edits: [...p.edits, kind + ' ' + id] };
}
export type Edit = 'smooth' | 'size' | 'colour' | 'opening';
export function change(p: AutoProject, id: string, action: Edit, colour?: string) {
  const s = p.stones.find(a => a.id === id)!;
  const next = { ...p, edits: [...p.edits, action + ' ' + id + (colour ? ' ' + colour : '')] };
  if (action === 'colour') {
    if (!colour || !/^#[0-9a-f]{6}$/i.test(colour)) throw Error('Ogiltig färg.');
    next.stones = p.stones.map(a => {
      if (partOf(a) !== partOf(s)) return a;
      if (p.colours.includes(a.id)) throw Error('Färgen är låst på del ' + partOf(a) + '.');
      return { ...a, metadata: { ...a.metadata, stoneColour: colour } };
    });
  } else if (action === 'opening') {
    const hole = p.candidateHoles.filter(h => h.part === partOf(s)).sort((a, b) => dist(a, s.center) - dist(b, s.center))[0];
    if (!hole) throw Error('Ingen identifierad öppning i den delen.');
    next.openings = [...p.openings, hole];
  } else {
    if (p.geometry.includes(id)) throw Error('Position och storlek är låsta för ' + id + '.');
    const copy = { ...s };
    if (action === 'size') {
      copy.stoneSize = p.recipe.pair.find(k => k !== s.stoneSize)!;
      copy.holeDiameterMm = p.recipe.measurements?.[copy.stoneSize] ?? spec(copy.stoneSize).holeDiameterMm;
    } else {
      const [a, , b] = triple(p, s);
      copy.center = { x: (a.center.x + b.center.x) / 2, y: (a.center.y + b.center.y) / 2 };
      if (dist(copy.center, s.center) < .00001) throw Error('Stenen ligger redan mitt i raden.');
    }
    next.stones = p.stones.map(a => a === s ? copy : a);
  }
  assertValid(next);
  return next;
}
export function localChoice(p: AutoProject, option: AutoProject, id: string) {
  const key = partOf(p.stones.find(s => s.id === id)!);
  if (p.recipe.source !== option.recipe.source || p.recipe.width !== option.recipe.width || p.recipe.pair.join() !== option.recipe.pair.join()) throw Error('Alternativet gäller ett annat underlag.');
  const original = p.stones.filter(s => partOf(s) === key);
  if (original.some(s => p.geometry.includes(s.id) || p.colours.includes(s.id))) throw Error('Del ' + key + ' har låsta stenar. Lås upp innan du byter placering.');
  const replacement = option.stones.filter(s => partOf(s) === key);
  if (!replacement.length) throw Error('Alternativet saknar motsvarande del.');
  const stoneColour = colourOf(original[0]!);
  const retained = p.stones.filter(s => partOf(s) !== key);
  const used = new Set(retained.map(s=>s.id));
  const inserted = replacement.map((s,i) => {
    let candidate = s.id;
    for (let n=0; used.has(candidate); n++) candidate = 'local-' + encodeURIComponent(key) + '-' + i + '-' + n;
    used.add(candidate);
    return { ...s, id:candidate, metadata:{ ...s.metadata, stoneColour } };
  });
  const next = {
    ...p, stones: [...retained, ...inserted],
    edits: [...p.edits, 'part ' + key + ' ' + option.method]
  };
  assertValid(next); return next;
}

/** Redistribute a short user-marked stroke. No neighbours outside the corridor can be moved. */
export function accentLine(p:AutoProject, start:string, end:string) {
  const a=p.stones.find(s=>s.id===start), b=p.stones.find(s=>s.id===end);
  if(!a||!b||a===b||a.stoneSize!==b.stoneSize||partOf(a)!==partOf(b))
    throw Error('Välj två olika stenar av samma storlek i samma del.');
  const length=dist(a.center,b.center);
  const pitch=spec(a.stoneSize,p.recipe.profile).pitchMm;
  if(!length || length>pitch*15)throw Error('Markera en kortare rak linje.');
  const ux=(b.center.x-a.center.x)/length,uy=(b.center.y-a.center.y)/length;
  const segment=p.stones.flatMap(s=>{
    if(s===a||s===b||s.stoneSize!==a.stoneSize||partOf(s)!==partOf(a))return [];
    const x=s.center.x-a.center.x,y=s.center.y-a.center.y;
    const position=x*ux+y*uy;
    if(position<=0 || position>=length || Math.abs(x*uy-y*ux)>pitch*.38)return [];
    return [{s,position}];
  }).sort((l,r)=>l.position-r.position);
  if(segment.some(({s})=>p.geometry.includes(s.id)))throw Error('En sten i raden är låst.');
  const intervals=segment.length+1;
  if(length/intervals>1.6*pitch)throw Error('Ett för stort avbrott finns i markeringen. Välj kortare del.');
  const moves=new Map(segment.map(({s},i)=>{
    const step=length*(i+1)/intervals;
    const center={x:a.center.x+ux*step,y:a.center.y+uy*step};
    if(dist(center,s.center)>pitch*.6)throw Error('Raden behöver ett större ingrepp. Välj en kortare del.');
    return [s.id,center];
  }));
  const ids=[start,...moves.keys(),end];
  const next={...p, stones:p.stones.map(s=>moves.has(s.id)?{...s,center:moves.get(s.id)!}:s),
    geometry:[...new Set([...p.geometry,...ids])],edits:[...p.edits,'line '+start+' '+end]};
  assertValid(next);
  return next;
}
