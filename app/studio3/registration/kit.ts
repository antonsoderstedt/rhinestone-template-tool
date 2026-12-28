import {
  commonFrame,
  placeByGap,
  projectToSheet,
  registrationMarks,
  type Direction,
} from '@/src/lib/rhinestone-engine/studio3/registration';
import {
  defaultMat,
  faceLabel,
  productionPlan,
  type FileEntry,
  type Mat,
  type Sheet,
  type Side,
} from '../export';
import { bounds, checkEditableProject, gap, nice, profile, type Project, type Stone } from '../project';
import { assemble, dotBounds, outlineVinyl, type Foil } from '../scene';

export function setClearance(p: Project, distance: number): Project {
  if (!Number.isFinite(distance) || distance < gap || distance > 25)
    throw Error('Ange en glipa från ' + nice(gap, 3) + ' till 25 mm.');
  return { ...p, registration: { gap: distance, sources: p.registration?.sources ?? [] } };
}
export function positionVinyl(p: Project, direction: Direction, distance: number): Project {
  const q = setClearance(p, distance);
  const scene = assemble(q);
  const moving = new Set(scene.vinyl.map((v) => v.owner));
  if (!moving.size || !scene.dots.length) throw Error('Välj en sida med både vinyl och strass.');
  const visible = p.layers.filter((l) => l.side === p.garment.side && !l.hidden);
  if (visible.some((l) => l.kind === 'fabric' || l.outlineLink))
    throw Error('Vid heltäckning eller länkad kontur kan du justera glipan och räkna om i stället.');
  if (
    visible.some(
      (l) =>
        l.material === 'vinyl' &&
        (!moving.has(l.id) ||
          l.locked ||
          l.pair ||
          (l.group && p.layers.some((other) => other.group === l.group && !moving.has(other.id)))),
    )
  )
    throw Error('Lås upp vinylen och lös upp spegelpar och blandade grupper först.');
  const delta = placeByGap(
    dotBounds(scene.dots),
    bounds(scene.vinyl.flatMap((v) => v.rings.flat())),
    distance,
    direction,
  );
  q.layers = p.layers.map((l) => (moving.has(l.id) ? { ...l, x: l.x + delta.x, y: l.y + delta.y } : l));
  checkEditableProject(q);
  const proposed = assemble(q);
  if (proposed.errors.length) throw Error(proposed.errors[0]);
  return q;
}

export function rebuildOutline(p: Project, id: string, distance?: number): Project {
  const old = p.layers.find((l) => l.id === id);
  if (!old?.outlineLink || old.locked || old.hidden) throw Error('Visa och lås upp konturen först.');
  const { project } = outlineVinyl(
    { ...p, layers: p.layers.filter((l) => l.id !== id) },
    old.outlineLink.source,
    old.ss,
    distance ?? old.outlineLink.gap,
  );
  const created = project.layers.at(-1)!;
  const next = {
    ...p,
    layers: p.layers.map((l) =>
      l.id === id ? { ...created, id, color: l.color, group: l.group, name: l.name } : l,
    ),
  };
  checkEditableProject(next);
  return next;
}

export type RegistrationFace = {
  side: Side;
  frame: ReturnType<typeof commonFrame>;
  marks: ReturnType<typeof registrationMarks>;
  sheets: Sheet[];
  dots: Stone[];
  vinyl: Foil[];
};
type Kit = { faces: RegistrationFace[]; files: FileEntry[]; errors: string[] };
export const sheetLabel = (s: Sheet) =>
  (s.material === 'vinyl' ? 'Vinyl · speglad' : 'Strass · ' + s.ss + ' · rättvänd') + ' · ' + s.color;
export const dimensions = (s: Sheet) => nice(s.w, 3) + ' × ' + nice(s.h, 3) + ' mm';
export const centre = (s: { x: number; y: number }) => 'X ' + nice(s.x, 3) + ' · Y ' + nice(s.y, 3) + ' mm';
export const shortName = (s: Sheet) => s.name.slice(s.name.indexOf('/') + 1);

// These alignment guides share the as-worn coordinates of placering-mm.json.
// Marks are deliberately outside all artwork, never paths in a cutting file.
function makeGuides(face: RegistrationFace, clearance: number): FileEntry[] {
  const { side, frame, marks, sheets, vinyl, dots } = face;
  const folder = faceLabel(side) + '/passning/';
  const viewBox = [frame.x - frame.w / 2, frame.y - frame.h / 2, frame.w, frame.h].join(' ');
  const svg = (inside: string) =>
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    frame.w +
    'mm" height="' +
    frame.h +
    'mm" viewBox="' +
    viewBox +
    '">' +
    inside +
    '</svg>';
  const crosses = marks
    .map(
      ({ x, y }, i) =>
        '<path data-passmark="' +
        (i + 1) +
        '" d="M' +
        (x - 2.5) +
        ' ' +
        y +
        'h5M' +
        x +
        ' ' +
        (y - 2.5) +
        'v5" fill="none" stroke="#111111" stroke-width="0.25"/>',
    )
    .join('');
  const print = vinyl
    .map((v) => '<path d="' + v.path + '" fill="' + v.color + '" fill-rule="evenodd"/>')
    .join('');
  const stones = dots
    .map(
      (d) =>
        '<circle cx="' +
        d.x +
        '" cy="' +
        d.y +
        '" r="' +
        d.d / 2 +
        '" fill="' +
        d.color +
        '" stroke="#4b4757" stroke-width="0.1"/>',
    )
    .join('');
  const boxes = sheets
    .map(
      (s) =>
        '<rect x="' +
        (s.x - s.w / 2) +
        '" y="' +
        (s.y - s.h / 2) +
        '" width="' +
        s.w +
        '" height="' +
        s.h +
        '" stroke="#7163ad" stroke-width="0.15" stroke-dasharray="2 1" fill="none"/>',
    )
    .join('');
  const steps = sheets.map((s, i) => ({
    ...s,
    order: i + 1,
    mirror: s.material === 'vinyl',
    cutMarks: marks.map((m) => projectToSheet(m, s, s.material === 'vinyl')),
  }));
  const files = [
    { name: folder + 'passmall-ej-skarfil.svg', data: svg(crosses + print + stones + boxes) },
    {
      name: folder + 'passning-mm.json',
      data: JSON.stringify(
        {
          side,
          units: 'mm',
          origin: 'Plaggets mittlinje och överkant',
          minClearance: clearance,
          frame,
          marks,
          steps,
        },
        null,
        2,
      ),
    },
  ];
  if (print)
    files.push(
      { name: folder + 'tryckoriginal.svg', data: svg(print) },
      { name: folder + 'tryck-passmall-ej-skarfil.svg', data: svg(crosses + print) },
    );
  if (stones) files.push({ name: folder + 'strass-passmall-ej-skarfil.svg', data: svg(crosses + stones) });
  return files;
}

export function registrationKit(
  p: Project,
  measured: Record<string, number> = {},
  mat: Mat = defaultMat,
): Kit {
  // Packed groups require independent placement. Registration always retains
  // their original coordinates, with the same material and margins.
  const plan = productionPlan(p, measured, { ...defaultMat, height: mat.height, pad: mat.pad });
  if (plan.errors.length) return { faces: [], files: [], errors: plan.errors };
  const clearance = p.registration?.gap ?? gap;
  const files = [...plan.files],
    faces: RegistrationFace[] = [];
  const readme = [
    'PASSNING · PROV · 1:1',
    profile.name + ' · 290 × ' + mat.height + ' mm · kantmarginal ' + mat.pad + ' mm.',
    'Vinyl har en egen gräns på 287 × 577 mm motiv per färg och sida.',
    ...Object.entries(measured).map(([ss, d]) => ss + ' · valt provmått ' + nice(d, 3) + ' mm.'),
    'X mäts åt höger från plaggets mittlinje. Y mäts nedåt från plaggets överkant.',
    'Skriv ut passmallarna i 100 %. Kontrollera måtten. Registrera de tre kryssen på papper och rikta in arkens kanter mot de streckade rutorna.',
    'Märkena sitter utanför motivet. Skär endast filerna i vinyl och strass. Spegla inget ytterligare.',
    'Använd antingen rättvänt tryckoriginal eller speglad vinyl för färgytorna. Vänd vinylens bärare före passning. Lägg därefter på strass i angiven ordning.',
    'Tryckoriginalet har samma yttermått som passmallen. Behåll dess tomma kanter. Passmallarna är enbart för kontroll.',
    'Minsta glipa mellan vinyl och hålkant är ' + nice(clearance, 3) + ' mm.',
    'I passning-mm.json mäts cutMarks från skärfilens övre vänstra hörn, även utanför arket. Kontrollera material och passning med ett prov.',
  ];
  for (const { side, stoneCount, vinylCount } of plan.sides) {
    const sheets = plan.sheets
      .filter((s) => s.side === side)
      .sort((a, b) => Number(a.material === 'flock') - Number(b.material === 'flock'));
    if (
      sheets.some((s) => !plan.files.some((file) => file.name === s.name)) ||
      sheets.filter((s) => s.material === 'flock').reduce((n, s) => n + s.count, 0) !== stoneCount ||
      sheets.filter((s) => s.material === 'vinyl').reduce((n, s) => n + s.count, 0) !== vinylCount
    )
      return {
        faces: [],
        files: [],
        errors: ['Ett skärark saknas eller har fel antal. Kontrollera samtliga lager före export.'],
      };
    if (!sheets.length) continue;
    const source = plan.files.find((f) => f.name === faceLabel(side) + '/guide/placering-mm.json');
    if (!source || sheets.some((s) => s.transfers))
      return { faces: [], files: [], errors: ['Placeringen kunde inte läsas.'] };
    const { vinyl, dots } = JSON.parse(source.data) as Pick<RegistrationFace, 'vinyl' | 'dots'>;
    const frame = commonFrame(sheets),
      marks = registrationMarks(frame);
    const face = { side, frame, marks, sheets, vinyl, dots };
    files.push(...makeGuides(face, clearance));
    faces.push(face);
    readme.push(
      '',
      faceLabel(side) + ' · ' + nice(frame.w, 3) + ' × ' + nice(frame.h, 3) + ' mm',
      ...marks.map((m, i) => 'Passmärke ' + (i + 1) + ' · ' + centre(m)),
      ...sheets.map(
        (s, i) =>
          i +
          1 +
          '. ' +
          shortName(s) +
          ' · ' +
          sheetLabel(s) +
          ' · ' +
          dimensions(s) +
          ' · mitt ' +
          centre(s),
      ),
    );
  }
  files.push({ name: 'PASSNING.txt', data: readme.join('\n') });
  return { files, faces, errors: [] };
}
