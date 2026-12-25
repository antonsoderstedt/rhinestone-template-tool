import { zipSync, strToU8 } from 'fflate';
import { exportSheets } from '../../studio2/studio3Cut';
import { garmentOrigin, type Face } from './preview/ground';
import { protectedAreas, protects } from './preview/mask';
import { models } from '../../studio2/wardrobe';
import { assemble, describePoints, dotBounds, path, type Entry, type Scene } from './scene';
import { bounds, nice, parseProject, profile, type Project } from './project';

export type FileEntry = { name: string; data: string };
export type Side = Project['garment']['side'];
type Box = { x: number; y: number; w: number; h: number };
type Placement = Box & { id: string; label: string; mirrored: boolean };
export type Sheet = Box & {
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
  const box = [face.x - face.w / 2, face.y - face.h / 2, face.w, face.h];
  const fabric = path(face.rings.map(r => r.map(([x, y]) => ({ x, y }))));
  const guide = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + face.w + 'mm" height="' + face.h +
      'mm" viewBox="' + box.join(' ') + '"><title>Placering · ej skärfil</title>',
    '<path d="' + fabric + '" fill-rule="evenodd" fill="' + p.garment.tone + '"/>',
    ...vinyl.map(v => '<path d="' + v.path + '" fill="' + v.color + '" fill-rule="evenodd"/>'),
    ...dots.map(d => '<circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.d / 2 + '" fill="' + d.color + '"/>'),
    '</svg>',
  ].join('');
  return [
    { name: prefix + 'placering-ej-skarfil.svg', data: guide },
    { name: prefix + 'placering-mm.json', data: JSON.stringify({
      garment: models[p.garment.model][0], side, origin: 'x=0 plaggets mittlinje, y=0 plaggets överkant, mm åt höger och nedåt',
      face: { ...physical(face), rings: face.rings.map(r => r.map(([x,y]) => {
        const pt = physical({ x, y });
        return [pt.x, pt.y];
      })) },
      placements, sheets, dots: dots.map(physical), vinyl: vinyl.map(v => {
        const rings = v.rings.map(r => r.map(physical));
        return { ...v, rings, path: path(rings) };
      }),
    }) },
  ];
}

function sideSheets(scene: Scene, plan: SidePlan) {
  const sheets: Sheet[] = [], files: FileEntry[] = [];
  const { side } = plan;
  const root = faceLabel(side) + '/';
  if (scene.dots.length) {
    const result = exportSheets(scene.dots);
    if (result.errors.length || !result.files.length)
      throw Error(result.errors.join(' ') || 'Inga strassark skapades.');
    for (const f of result.files) {
      const name = root + 'strass/' + f.name;
      sheets.push({ side, name, material: 'flock', ...readSheet(f.svg) });
      files.push({ name, data: f.svg });
    }
  }
  for (const color of new Set(scene.vinyl.map(v => v.color.toLowerCase()))) {
    const pieces = scene.vinyl.filter(v => v.color.toLowerCase() === color);
    const box = bounds(pieces.flatMap(v => v.rings.flat()));
    if (box.w > 287 || box.h > 577) {
      plan.issueIds.push(...new Set(pieces.map(v => v.owner)));
      plan.errors.push('Vinylmotivet är för stort för ett ark på 29 × 58 cm. Minska bredden eller avståndet mellan delarna.');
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
    'Studio 3.0 · PROV', p.name, models[p.garment.model][0] + ' · ' + p.garment.size,
    ...plan.sides.map(({side}) => {
      const measure = p.garment.photos?.[side] ?? p.garment.measurement;
      return faceLabel(side) + ' · ' + (measure ? 'Egna mått ' + nice(measure.w,2) + ' × ' + nice(measure.h,2) +
        ' mm. Kontrollera tryckytan.' : 'Uppskattade mått. Mät plagget före överföring.');
    }),
    'Bara synliga lager ingår. Kontrollera arkens storlek i mm efter import.',
    'Vinylen är redan spegelvänd. Stenmallarna är rättvända. Fäst varje ark som en enhet.',
    'Placering visar motivet som det ska bäras. Den filen är endast en guide.',
    'X mäts från mittlinjen, negativt åt vänster i bilden. Y mäts nedåt från plaggets överkant.',
    'Prova först material, håldiameter och passning på din maskin.',
    ...Object.entries(measured).map(([ss, d]) => 'Valt provmått ' + ss + ' · ' + nice(d, 2) + ' mm'),
    '', 'Material för ett plagg',
    ...plan.stock.map(r => r.ss + ' ' + r.color + ' × ' + r.count),
    ...plan.sides.flatMap(row => !row.placements.length ? [] : [
      '', faceLabel(row.side) + ' · ' + row.stoneCount + ' stenar · ' + row.vinylCount + ' vinyldelar',
      ...row.placements.map(b => b.label + (b.mirrored ? ' · spegelkopia' : '') + ' · ' + dimensions(b)),
      ...plan.sheets.filter(s => s.side === row.side).map(s => s.name + ' · ' + dimensions(s)),
    ]),
  ].join('\n');
}

export function productionPlan(project: Project, measured: Record<string, number> = {}): ProductionPlan {
  const plan: ProductionPlan = {
    sides: (['front', 'back'] as const).map(side =>
      ({ side, errors: [], issueIds: [], placements: [], stoneCount: 0, vinylCount: 0 })),
    stock: [], sheets: [], errors: [], files: [],
  };
  try {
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
          const batch = sideSheets(scene, row);
          const sheets = batch.sheets.map(physical);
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
