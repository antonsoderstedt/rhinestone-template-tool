import { zipSync, strToU8 } from 'fflate';
import { vinylOrder } from '@/src/lib/rhinestone-engine/studio3/registration';
import { exportSheets } from '../../studio2/studio3Cut';
import { garmentName, garmentOrigin, type Face } from './preview/ground';
import { protectedAreas, protects } from './preview/mask';
import {partName,type PanelLayout} from './parts/data';
import { outlineVersion } from './registration/data';
import { models } from '../../studio2/wardrobe';
import { assemble, describePoints, dotBounds, path, type Entry, type Scene } from './scene';
import { bounds, nice, parseProject, profile, type Layer, type Project } from './project';

export type FileEntry = { name: string; data: string };
export type Side = Project['garment']['side'];
type Box = { x: number; y: number; w: number; h: number };
type Placement = Box & { id: string; label: string; mirrored: boolean };
export type Mat = {
  height: 290 | 590;
  pad: 3 | 5 | 8 | 10;
  pack: boolean;
  splitPairs?: boolean;
  together: Record<string, number>;
};
export const defaultMat: Mat = { height: 290, pad: 5, pack: false, together: {} };
export const matUnit = (l: Layer) => l.side + '/' + (l.group ?? l.id);
type Transfer = Box & { ids: string[]; cutX: number; cutY: number };
export type Sheet = Box & {
  transfers?: Transfer[];
  name: string;
  side: Side;
  material: 'flock' | 'vinyl';
  color: string;
  ss?: string;
  count: number;
};
export type SidePlan = {
  side: Side;
  errors: string[];
  issueIds: string[];
  stoneCount: number;
  vinylCount: number;
  placements: Placement[];
};
export type ProductionPlan = {
  sides: SidePlan[];
  stock: ReturnType<typeof describePoints>;
  sheets: Sheet[];
  errors: string[];
  files: FileEntry[];
};
export const faceLabel = (side: Side) => side === 'front' ? 'Fram' : 'Bak';
const errorMessage = (e: unknown) => e instanceof Error ? e.message : 'Kunde inte verifiera skärfilerna.';
const trialValues = (ss: string) =>
  profile.holePresets?.find(p => p.stoneSize === ss)?.calibrationValuesMm ?? [];

function readSheet(svg: string) {
  const w = Number(svg.match(/\bwidth="([^"]+)mm"/)?.[1]);
  const h = Number(svg.match(/\bheight="([^"]+)mm"/)?.[1]);
  const box = svg.match(/\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
  const ss = svg.match(/\bdata-stone-size="([^"]+)"/)?.[1];
  const color = svg.match(/\bdata-stone-colour="(#[0-9a-f]{6})"/i)?.[1].toLowerCase();
  const count = svg.match(/<circle\b/g)?.length ?? 0;
  if (!color || !ss || !count || !box || box.length !== 4 || !box.every(Number.isFinite) ||
      w <= 0 || h <= 0 || box[2] !== w || box[3] !== h)
    throw Error('Kan inte läsa tillbaka arkets mått och innehåll.');
  return { x: box[0] + w / 2, y: box[1] + h / 2, w, h, ss, color, count };
}

/** Isolated test piece. Use the same round-trip validation as all other flocks. */
export function calibrationSample(ss: string) {
  const values = [...trialValues(ss)];
  if (!values.length) throw Error('Stenstorleken saknar provmått.');
  const result = exportSheets(values.flatMap((d, i) => [0, 1, 2].map(j =>
    ({ x: i * 9, y: j * 8, d, ss, color: '#ffffff', id: 'prov-' + i + '-' + j }))));
  if (result.errors.length || result.files.length !== 1)
    throw Error(result.errors.join(' ') || 'Provbiten kunde inte verifieras.');
  const data = result.files[0].svg;
  return { ...readSheet(data), name: 'PROV-' + ss + '-' + values.join('_') + 'mm.svg', values, data };
}

/** Rerun the complete scene preflight with frozen coordinates. No recalculation
 * of fills or thinning of dots is allowed when trying different diameters. */
function trialScene(p: Project, measured: Record<string, number>) {
  const original = assemble(p);
  if (original.errors.length || !Object.keys(measured).length) return original;
  const layers = original.entries.map(({ layer, local }) => {
    if (layer.material === 'vinyl') return layer;
    const dots = local.map(dot => ({ ...dot, d: measured[dot.ss] ?? dot.d }));
    return { ...layer, kind: 'dots' as const, protection: undefined, dots, width: dotBounds(dots).w, limit: dots.length };
  });
  // The original links passed preflight. Only trial diameters and the enclosing
  // boxes have changed. Preserve their clearances on the frozen copies.
  for (const layer of layers) if (layer.outlineLink) {
    const source = layers.find(l => l.id === layer.outlineLink!.source);
    if (source) layer.outlineLink = { ...layer.outlineLink, geometry: outlineVersion(source, layer) };
  }
  const scene = assemble({ ...p, layers });
  if (scene.dots.length !== original.dots.length || scene.dots.some((dot, i) => {
    const other = original.dots[i];
    // Vinyl exclusions can leave gaps in the original display IDs. The
    // owner, filtered source index and final coordinates identify the hole.
    return dot.owner !== other.owner || dot.source !== other.source || dot.x !== other.x || dot.y !== other.y ||
      dot.ss !== other.ss || dot.color !== other.color || dot.d !== (measured[other.ss] ?? other.d);
  })) throw Error('Provmåtten skulle ändra motivets placering. Välj projektets hålmått.');
  for (const { layer } of original.entries) if (layer.protection) {
    const mask = protectedAreas(p.garment, layer.protection);
    const changed = scene.entries.find(entry => entry.layer.id === layer.id);
    if (changed?.dots.some(d => protects(mask,d)))
      throw Error('Provmåtten når en skyddad söm eller ficka. Öka marginalen eller välj projektets hålmått.');
  }
  return scene;
}

function placement({ layer, dots, vinyl }: Entry): Placement[] {
  const boxes = vinyl.length ? vinyl.map(v => bounds(v.rings.flat())) :
    layer.pair ? [dotBounds(dots.slice(0, dots.length / 2)), dotBounds(dots.slice(dots.length / 2))] :
    dots.length ? [dotBounds(dots)] : [];
  return boxes.map((box, i) => ({
    ...box, id: layer.id, label: layer.name, mirrored: i === 1,
  }));
}

// The art and machine coordinates stay unchanged. Every measurement we hand
// to the operator uses the same top-centre origin on that garment side.
function physicalCoordinates(face: Face) {
  const origin = garmentOrigin(face);
  return <T extends { x: number; y: number }>(point: T) => ({
    ...point, x: +(point.x - origin.x).toFixed(6), y: +(point.y - origin.y).toFixed(6),
  });
}

function guides(p: Project, scene: Scene, plan: SidePlan, sheets: Sheet[]): FileEntry[] {
  const { face, dots, vinyl } = scene;
  const { side, placements } = plan;
  const physical = physicalCoordinates(face);
  const prefix = faceLabel(side) + '/guide/';
  const marks=p.panels?.marks.filter(m=>m.side===side)??[];
  const keep=p.panels?.keep.filter(m=>m.side===side)??[];
  const origin=garmentOrigin(face);
  const box = [face.x - face.w / 2, face.y - face.h / 2, face.w, face.h];
  const fabric = path(face.rings.map(r => r.map(([x, y]) => ({ x, y }))));
  const guide = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + face.w + 'mm" height="' + face.h +
      'mm" viewBox="' + box.join(' ') + '"><title>Placering · ej skärfil</title>',
    '<path d="' + fabric + '" fill-rule="evenodd" fill="' + p.garment.tone + '"/>',
    ...vinyl.map(v => '<path d="' + v.path + '" fill="' + v.color + '" fill-rule="evenodd"/>'),
    ...dots.map(d => '<circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.d / 2 + '" fill="' + d.color + '"/>'),
    ...marks.map((m,i)=>'<g transform="translate('+(m.x+origin.x)+' '+(m.y+origin.y)+')"><path d="M-5 0H5M0 -5V5" stroke="#ef4894" stroke-width="1"/><text x="5" y="-5" font-size="9" fill="#ef4894">'+(i+1)+'</text></g>'),
    '</svg>',
  ].join('');
  return [
    { name: prefix + 'placering-ej-skarfil.svg', data: guide },
    { name: prefix + 'placering-mm.json', data: JSON.stringify({
      garment: models[p.garment.model][0], label: p.garment.label, side, origin: 'x=0 plaggets mittlinje, y=0 plaggets överkant, mm åt höger och nedåt',
      face: { ...physical(face), rings: face.rings.map(r => r.map(([x,y]) => {
        const pt = physical({ x, y });
        return [pt.x, pt.y];
      })) },
      ...(p.panels&&{marks,keep,split:p.panels.split}),
      placements, sheets, dots: dots.map(physical), vinyl: vinyl.map(v => {
        const rings = v.rings.map(r => r.map(physical));
        return { ...v, rings, path: path(rings) };
      }),
    }) },
  ];
}

function sideSheets(scene: Scene, plan: SidePlan, mat: Mat, layout?:PanelLayout) {
  const sheets: Sheet[] = [], files: FileEntry[] = [];
  const { side } = plan;
  const root = faceLabel(side) + '/';
  if (scene.dots.length) {
    const units = new Map(scene.entries.map(({ layer }) => [layer.id, matUnit(layer)]));
    // Pair halves are contiguous in the frozen scene, just as in placement().
    // Neither a canvas group nor an explicit attachment can be split.
    const second = new Set(
      mat.pack && mat.splitPairs
        ? scene.entries
            .filter((e) => e.layer.pair && !e.layer.group)
            .flatMap((e) => e.dots.slice(e.dots.length / 2).map((d) => d.id))
        : []
    );
    const groups = mat.pack
      ? scene.dots.map((d) => {
          const key = units.get(d.owner)!;
          const id = mat.together[key];
          if (id === undefined) return second.has(d.id) ? key + '/pair' : key;
          if (!Number.isInteger(id) || id < 1 || id > 40)
            throw Error('Välj en giltig grupp för packningen.');
          return 'joined/' + id;
        })
      : undefined;
    const byPart=new Map<string,Scene['dots']>();
    const neck=new Set(scene.entries.filter(e=>e.layer.neckLabel).map(e=>e.layer.id));
    if (mat.pack && (layout?.split || neck.size))
      throw Error(neck.size ? 'Stäng av packning för att hålla nacketiketten på eget ark.' : 'Stäng av packning eller uppdelning per plaggdel.');
    for(const dot of scene.dots){
      const part=neck.has(dot.owner)?'nacke':layout?.split?partName(layout,side,dot,scene.face):'';
      if(!byPart.has(part))byPart.set(part,[]);
      byPart.get(part)!.push(dot);
    }
    for(const [part,points] of byPart){
    const result = exportSheets(points, { height: mat.height, pad: mat.pad, groups });
    if (result.errors.length || !result.files.length)
      throw Error(result.errors.join(' ') || 'Inga strassark skapades.');
    for (const f of result.files) {
      const name = root + 'strass/' + (part?part+'/':'') + f.name;
      const meta = readSheet(f.svg);
      if (meta.w > 290 || meta.h > mat.height)
        throw Error('Arket är ' + nice(meta.w,3) + ' × ' + nice(meta.h,3) + ' mm med marginal. Minska motivet eller välj en större skäryta.');
      if (f.parts) {
        const transfers = f.parts.map(({ indices, dx, dy }) => {
          const source = indices.map((i) => scene.dots[i]);
          const b = dotBounds(source);
          const cutX = b.x + dx - meta.x + meta.w / 2,
            cutY = b.y + dy - meta.y + meta.h / 2;
          if (
            cutX - b.w / 2 < mat.pad - 1e-6 ||
            cutY - b.h / 2 < mat.pad - 1e-6 ||
            cutX + b.w / 2 > meta.w - mat.pad + 1e-6 ||
            cutY + b.h / 2 > meta.h - mat.pad + 1e-6
          )
            throw Error('Kontrollera avståndet till arkets kant.');
          return { ...b, ids: Array.from(new Set(source.map((d) => d.owner))), cutX, cutY };
        });
        const origin = dotBounds(f.parts.flatMap((part) => part.indices.map((i) => scene.dots[i])));
        sheets.push({ side, name, material: 'flock', ...meta, x: origin.x, y: origin.y, transfers });
      } else sheets.push({ side, name, material: 'flock', ...meta });
      files.push({ name, data: f.svg });
    }
    // The planner verifies the physical round trip per file. A partition must
    // also contain a complete, disjoint set of the original centres.
    if(part){
      const found=new Set<number>();
      for(const file of result.files)for(const m of file.svg.matchAll(/<circle\b[^>]*?\bcx="([^"]+)" cy="([^"]+)" r="([^"]+)"[^>]*?data-stone-id="p(\d+)"/g)){
        const i=Number(m[4]),d=points[i];
        if(!d||found.has(i)||Math.abs(d.x-Number(m[1]))>.001||Math.abs(d.y-Number(m[2]))>.001||Math.abs(d.d/2-Number(m[3]))>.001)throw Error('Passningen på plaggdelen stämmer inte med originalet.');
        found.add(i);
      }
      if(found.size!==points.length)throw Error('Alla hål kunde inte återmonteras på plaggdelen.');
    }
    }
  }
  for (const color of vinylOrder(scene.vinyl)) {
    const pieces = scene.vinyl.filter(v => v.color.toLowerCase() === color);
    const box = bounds(pieces.flatMap(v => v.rings.flat()));
    if (box.w > 287 || box.h > 577) {
      plan.issueIds.push(...new Set(pieces.map(v => v.owner)));
      const names = [...new Set(pieces.map(v => scene.entries.find(e=>e.layer.id===v.owner)?.layer.name))];
      plan.errors.push('Vinylmotivet är för stort · ' + color + ' · ' + nice(box.w, 2) + ' × ' + nice(box.h, 2) +
        ' mm. Högst 287 × 577 mm per färg och sida. Minska bredden eller avståndet mellan ' + names.join(', ') + '.');
      continue;
    }
    const w = +(box.w + 2).toFixed(4), h = +(box.h + 2).toFixed(4);
    const paths = pieces.map(v => {
      const d = path(v.rings.map(r => r.map(q => ({ x: w / 2 + box.x - q.x, y: h / 2 + q.y - box.y }))));
      if (!d) throw Error('En vinylkontur saknas.');
      return '<path d="' + d + '" fill="' + color + '" fill-rule="evenodd"/>';
    });
    const name = root + 'vinyl/PROV-speglad-' + color.slice(1) + '.svg';
    sheets.push({ name, side, color, material: 'vinyl', count: pieces.length, w, h, x: box.x, y: box.y });
    files.push({ name, data: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + 'mm" height="' +
      h + 'mm" viewBox="0 0 ' + w + ' ' + h + '">' + paths.join('') + '</svg>' });
  }
  return { sheets, files };
}

function instructions(p: Project, plan: ProductionPlan, measured: Record<string, number>) {
  const dimensions = (b: Box) => nice(b.w, 2) + ' × ' + nice(b.h, 2) + ' mm · mitt X ' +
    nice(b.x, 2) + ', Y ' + nice(b.y, 2) + ' mm';
  return [
    'Studio 3.0 · PROV', p.name, garmentName(p.garment),
    ...plan.sides.map(({side}) => {
      const measure = p.garment.photos?.[side] ?? p.garment.measurement;
      return faceLabel(side) + ' · ' + (measure ? 'Egna mått ' + nice(measure.w,2) + ' × ' + nice(measure.h,2) +
        ' mm. Kontrollera tryckytan.' : 'Uppskattade mått. Mät plagget före överföring.');
    }),
    'Bara synliga lager ingår. Kontrollera arkens storlek i mm efter import.',
    'Vinylen är redan spegelvänd. Stenmallarna är rättvända. Fäst varje ark som en enhet.',
    'Placering visar motivet som det ska bäras. Den filen är endast en guide.',
    'X mäts från mittlinjen, negativt åt vänster i bilden. Y mäts nedåt från plaggets överkant.',
    ...(p.panels?plan.sides.flatMap(({side})=>p.panels!.marks.filter(m=>m.side===side).map((m,i)=>faceLabel(side)+' · passpunkt '+(i+1)+' · '+m.label+' · X '+nice(m.x,2)+' Y '+nice(m.y,2)+' mm')):[]),
    'Prova först material, håldiameter och passning på din maskin.',
    ...Object.entries(measured).map(([ss, d]) => 'Valt provmått ' + ss + ' · ' + nice(d, 2) + ' mm'),
    ...(plan.sheets.some(s => s.transfers) ? [
      'Dela packade ark mellan grupperna efter skärning. Överför varje grupp för sig.',
      'På arket mäts gruppens mitt från övre vänstra hörnet. På plagget gäller mittlinjen och överkanten.',
    ] : []),
    '', 'Material för ett plagg',
    ...plan.stock.map(r => r.ss + ' ' + r.color + ' × ' + r.count),
    ...plan.sides.flatMap(row => !row.placements.length ? [] : [
      '', faceLabel(row.side) + ' · ' + row.stoneCount + ' stenar · ' + row.vinylCount + ' vinyldelar',
      ...row.placements.map(b => b.label + (b.mirrored ? ' · spegelkopia' : '') + ' · ' + dimensions(b)),
      ...plan.sheets.filter(s => s.side === row.side).flatMap(s => s.transfers ? [
        s.name + ' · ' + nice(s.w, 2) + ' × ' + nice(s.h, 2) + ' mm',
        ...s.transfers.map((t, i) => 'Del ' + (i + 1) + ' · ark X ' + nice(t.cutX, 2) +
          ', Y ' + nice(t.cutY, 2) + ' mm · plagg ' + dimensions(t)),
      ] : [s.name + ' · ' + dimensions(s)]),
    ]),
  ].join('\n');
}

export function productionPlan(project: Project, measured: Record<string, number> = {}, mat: Mat = defaultMat): ProductionPlan {
  const plan: ProductionPlan = {
    sides: (['front', 'back'] as const).map(side =>
      ({ side, errors: [], issueIds: [], placements: [], stoneCount: 0, vinylCount: 0 })),
    stock: [], sheets: [], errors: [], files: [],
  };
  try {
    if (![290,590].includes(mat.height) || ![3,5,8,10].includes(mat.pad))
      throw Error('Välj giltig skäryta och kantmarginal för flock.');
    const p = parseProject(JSON.stringify(project));
    if (Object.entries(measured).some(([ss, d]) => !trialValues(ss).includes(d)))
      throw Error('Välj ett hålmått från provbiten.');
    const stock = new Map<string, ProductionPlan['stock'][number]>();
    for (const row of plan.sides) {
      const { side } = row;
      if (!p.layers.some(l => !l.hidden && l.side === side)) continue;
      try {
        const scene = trialScene({ ...p, garment: { ...p.garment, side } }, measured);
        row.errors = scene.errors;
        row.issueIds = Array.from(scene.issueIds);
        row.stoneCount = scene.dots.length;
        row.vinylCount = scene.vinyl.length;
        const physical = physicalCoordinates(scene.face);
        row.placements = scene.entries.flatMap(placement).map(physical);
        for (const group of describePoints(scene.dots)) {
          const color = group.color.toLowerCase(), key = group.ss + color;
          const entry = stock.get(key);
          if (entry) entry.count += group.count;
          else stock.set(key, { ...group, color });
        }
        if (!row.errors.length) {
          const batch = sideSheets(scene, row, mat,p.panels);
          // For packed files the physical location belongs to each transfer.
          const sheets = batch.sheets.map(s => s.transfers
            ? { ...physical(s), transfers: s.transfers.map(physical) }
            : physical(s));
          plan.sheets.push(...sheets);
          plan.files.push(...batch.files, ...guides(p, scene, row, sheets));
        }
      } catch (error) {
        row.errors.push(errorMessage(error));
      }
      plan.errors.push(...row.errors.map(message => faceLabel(side) + ' · ' + message));
    }
    plan.stock = Array.from(stock.values());
    if (!plan.errors.length && !plan.sheets.length) plan.errors.push('Lägg till ett synligt lager först.');
    if (!plan.errors.length) plan.files.push({ name: 'LAS-MIG.txt', data: instructions(p, plan, measured) });
  } catch (error) {
    plan.errors.push(errorMessage(error));
  }
  // One bad side invalidates the entire export, even individual downloads.
  if (plan.errors.length) {
    plan.files = [];
    plan.sheets = [];
  }
  return plan;
}

export function exportTrial(project: Project): FileEntry[] {
  const result = productionPlan(project);
  if (result.errors.length) throw Error(result.errors.join(' '));
  return result.files;
}

export function archive(files: FileEntry[]) {
  return zipSync(Object.fromEntries(files.map(f => [f.name, strToU8(f.data)])), { level: 4 });
}

// Repeating a cut is a byte-identical copy of the verified trial SVG.
// Guides, the inventory and the project stay in units of one garment.
export function seriesFiles(plan: ProductionPlan, copies: number, reuse: boolean): FileEntry[] {
  if (plan.errors.length || !plan.sheets.length || !plan.files.length)
    throw Error('Kontrollera skärarken först.');
  if (!Number.isInteger(copies) || copies < 1 || copies > 1000) throw Error('Välj 1–1 000 plagg.');
  if (copies === 1) return plan.files;
  const repeat = new Set(plan.sheets.filter((s) => !reuse || s.material === 'vinyl').map((s) => s.name));
  const files = plan.files.filter((f) => repeat.has(f.name));
  const extra = (copies - 1) * files.reduce((sum, f) => sum + f.data.length, 0);
  if (extra > 48000000 || plan.files.length + files.length * (copies - 1) > 4000)
    throw Error(
      'För stor serie för en ZIP. Välj en uppsättning och upprepa skärningen i skärprogrammet.'
    );
  const info = [
    'Serie · ' + copies + ' plagg · PROV',
    files.length
      ? 'Originalfilerna gäller plagg 1. Extra skärfiler finns per plagg under Kopior.'
      : 'En uppsättning räcker till hela serien.',
    reuse ? 'Återanvänd flockmallarna för alla plagg.' : 'Skär en uppsättning per plagg.',
    'Samma placeringsguide gäller varje plagg.',
    '',
  ].join('\n');
  const output = plan.files.map((f) =>
    f.name === 'LAS-MIG.txt' ? { ...f, data: info + '\n' + f.data } : f
  );
  for (let i = 2; i <= copies; i++)
    for (const f of files)
      output.push({ name: 'Kopior/' + String(i).padStart(4, '0') + '/' + f.name, data: f.data });
  return output;
}
