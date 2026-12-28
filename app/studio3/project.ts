import { validDrawing, type Drawing } from './drawing/recipe';
import { validatePattern, type PaperPattern } from '@/src/lib/rhinestone-engine/studio3/curved';
import {validateRepeat, type RepeatSpec} from './repeat/data';
import { validateLetterDesign, type LetterDesign } from './alphabets/data';
import {validateRegistration,validateOutlineLink,type Registration,type OutlineLink} from './registration/data';
import {validateLayout,validatePunch,type PanelLayout,type Punch} from './parts/data';
import { validPattern, type Pattern } from './pattern/spec';
import { cleanRecipe, kinds } from '../../studio2/atelierRecipes';
import { models, measured, sizeFor } from '../../studio2/wardrobe';
import { getDefaultMaterialProfile } from '../../studio2/cutEngine';
import { ground, garmentOrigin, validGarmentExtras, validProtection, type Guard, type Garment } from './preview/ground';
import { arabicFont, fonts, localId } from './lettering/fonts';
import { validTextPath } from './lettering/path';
export { arabicFont, fonts };

export type Point = { x: number; y: number };
export type Stone = Point & { ss: string; d: number; color: string; fixedColor?: true };
export type Recipe = ReturnType<typeof cleanRecipe>;
export const profile = getDefaultMaterialProfile();
export const gap = profile.minimumEdgeSpacingMm;
export const holes: Record<string, number> = Object.fromEntries(
  (profile.holePresets ?? []).map((p) => [p.stoneSize, p.holeDiameterMm])
);
export const crystal = '#ecf3ff';
export const rose = '#ff9ed4';
export const swatches = [crystal, rose, '#ce143f', '#9361ef', '#69b6ff', '#93ead8', '#f8ce77', '#262438'];
export const fills = {
  contour: 'Kontur',
  double: 'Dubbel kontur',
  flow: 'Följ formen',
  hex: 'Tät fyllning',
  grid: 'Rutnät',
  diagonal: 'Diagonalt',
  pave: 'Blandade storlekar',
  infill: 'Luckfyllning · två storlekar',
  rings: 'Koncentriska ringar',
  spiral: 'Spiral',
  scatter: 'Strössel',
  fadeDown: 'Tona nedåt',
  fadeUp: 'Tona uppåt',
  fadeRadial: 'Tona från mitten',
};
export const brushes = {
  smooth: 'Mjuk linje',
  line: 'Rak linje',
  double: 'Dubbelrad',
  scatter: 'Glitter',
  fade: 'Avtoning',
  mixed: 'Växlande storlek',
  raw: 'Frihand',
};
export const isArabic = (text: string) => /\p{Script_Extensions=Arabic}/u.test(text);
export const isArabicName = (text: string) => text.length <= 64 && !!text.trim() && !/[^ء-غف-ي ]/u.test(text);
export const shapes = {
  heart: 'Hjärta',
  star: 'Stjärna',
  spark: 'Glitter',
  round: 'Cirkel',
  moon: 'Måne',
  flower: 'Blomma',
  bolt: 'Blixt',
  diamond: 'Diamant',
  square: 'Kvadrat',
};
type LayerKind = 'recipe' | 'dots' | 'shape' | 'text' | 'stroke' | 'fabric';
export type Layer = Point & {
  id: string;
  name: string;
  kind: LayerKind;
  side: Garment['side'];
  material: 'vinyl' | 'stone';
  width: number;
  rotation: number;
  pair: boolean;
  group?: string;
  flip: boolean;
  locked: boolean;
  hidden: boolean;
  color: string;
  accent: string;
  ss: string;
  extra: number;
  style: string;
  limit: number;
  seed: number;
  recipe?: Recipe;
  pattern?: Pattern;
  dots?: Stone[];
  rings?: Point[][];
  text?: string;
  textPath?: Point[];
  protection?: Guard;
  punch?: Punch;
  repeat?: RepeatSpec;
  letterDesign?: LetterDesign;
  outlineLink?: OutlineLink;
  neckLabel?: boolean;
  sleeveArc?: boolean;
  font?: string;
  curve?: number;
  tracking?: number;
  exclusions?: Point[];
  drawing?: Drawing;
};
export type Project = { format: 'studio3.1'; name: string; garment: Garment; layers: Layer[]; panels?:PanelLayout; registration?: Registration; curved?:PaperPattern };
export const nice = (n: number, precision = 1) =>
  (Math.abs(n) < 0.5 * 10 ** -precision ? 0 : n).toLocaleString('sv-SE', {
    maximumFractionDigits: precision,
  });
export const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
export const projectName = (s: string) => s.trim().slice(0, 72) || 'Utan titel';
export function layerBase(kind: LayerKind, name: string, extra: Partial<Layer> = {}): Layer {
  return {
    kind,
    id: '',
    name,
    side: 'back',
    material: 'stone',
    x: 0,
    y: 0,
    width: 95,
    rotation: 0,
    pair: false,
    flip: false,
    locked: false,
    hidden: false,
    color: crystal,
    accent: rose,
    ss: 'SS6',
    extra: 0,
    style: 'contour',
    limit: 5000,
    seed: 7,
    ...extra,
  };
}
export function motif(input: Partial<Recipe>, patch: Partial<Layer> = {}) {
  const recipe = cleanRecipe({ ss: 'SS6', decoration: 'none', width: 96, budget: 400, ...input });
  return layerBase('recipe', kinds[recipe.kind], {
    recipe,
    width: recipe.width,
    ss: recipe.ss,
    limit: recipe.budget,
    seed: recipe.seed,
    ...patch,
  });
}
export function createProject(): Project {
  return {
    format: 'studio3.1',
    name: 'Midnight Denim',
    garment: { model: 'jeans', size: 'M', side: 'back', tone: models.jeans[4] },
    layers: [
      motif(
        { kind: 'butterfly', wing: 'sharp', style: 'y2k', detail: 3 },
        { id: 'l1', name: 'Fjäril', x: -105.45, y: 183, pair: true }
      ),
      ...[0, 1, 2].map((i) =>
        layerBase('shape', 'Stjärna ' + (i + 1), {
          id: 'l' + (i + 2),
          rings: centered([shape('spark')], 32 - i * 6).rings,
          width: 32 - i * 6,
          x: [-144, -113, -145][i],
          y: 285 + i * 49,
          pair: true,
          rotation: i === 1 ? 15 : 0,
          color: i === 1 ? rose : crystal,
          style: 'hex',
        })
      ),
    ],
  };
}
export function matrixPoint(l: Layer, p: Point, mirror = false, axis = 0): Point {
  const a = (l.rotation * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    x = l.flip ? -p.x : p.x;
  const worldX = l.x + x * c - p.y * s;
  return { x: mirror ? 2 * axis - worldX : worldX, y: l.y + x * s + p.y * c };
}
export function bounds(points: readonly Point[]) {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  for (const p of points) {
    a = Math.min(a, p.x);
    b = Math.min(b, p.y);
    c = Math.max(c, p.x);
    d = Math.max(d, p.y);
  }
  return points.length ? { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b } : { x: 0, y: 0, w: 0, h: 0 };
}
export function centered(rings: Point[][], target?: number) {
  const b = bounds(rings.flat()),
    ratio = target ? target / (b.w || b.h || 1) : 1;
  return {
    ...b,
    width: b.w * ratio,
    height: b.h * ratio,
    rings: rings.map((r) => r.map((p) => ({ x: (p.x - b.x) * ratio, y: (p.y - b.y) * ratio }))),
  };
}
export function shape(type: keyof typeof shapes): Point[] {
  if (type === 'bolt')
    return [
      [0, -10],
      [-7, 2],
      [-1, 2],
      [-4, 11],
      [8, -3],
      [2, -3],
      [6, -10],
    ].map(([x, y]) => ({ x, y }));
  if (type === 'square')
    return [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 1 },
      { x: -1, y: 1 },
    ];
  if (type === 'moon')
    return Array.from({ length: 82 }, (_, i) => {
      const a = i < 41 ? Math.PI * (0.32 + (1.36 * i) / 40) : Math.PI * (1.5 - (i - 41) / 40);
      return i < 41
        ? { x: Math.cos(a), y: Math.sin(a) }
        : { x: Math.cos(0.32 * Math.PI) + 0.76 * Math.cos(a), y: Math.sin(0.32 * Math.PI) * Math.sin(a) };
    });
  const n = type === 'star' ? 10 : type === 'diamond' ? 4 : 144;
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n,
      s = Math.sin(a),
      c = Math.cos(a);
    if (type === 'heart')
      return { x: 16 * s ** 3, y: -13 * c + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a) };
    if (type === 'spark') return { x: s ** 3, y: -(c ** 3) };
    const r = type === 'flower' ? 0.75 + 0.25 * Math.cos(a * 6) : type === 'star' && i % 2 ? 0.44 : 1;
    return { x: r * s, y: -r * c };
  });
}
export function resize(l: Layer, w: number) {
  const width = clamp(w, l.recipe ? (l.recipe.pair ? 86 : 40) : 5, l.recipe ? 220 : 1200);
  return { ...l, width: l.recipe ? Math.round(width) : width };
}
export function add(p: Project, items: Layer[]): Project {
  const ids = new Set(p.layers.map((l) => l.id));
  for (const source of p.registration?.sources ?? []) for (const id of source.ids) ids.add(id);
  for (const l of p.layers) if (l.outlineLink) ids.add(l.outlineLink.source);
  let i = 1;
  const fresh = items.map((l) => {
    while (ids.has('l' + i)) i++;
    const id = 'l' + i++;
    const copy = { ...l, id };
    delete copy.group;
    return copy;
  });
  return { ...p, layers: [...p.layers, ...fresh] };
}
export function alter(p: Project, id: string, edit: Partial<Layer>, moveGroup = true): Project {
  const l = p.layers.find((item) => item.id === id);
  if (!l || (l.locked && Object.keys(edit).some((k) => k !== 'locked' && k !== 'hidden'))) return p;
  const updated = { ...l, ...edit, id };
  if (l.letterDesign && updated.letterDesign && edit.color && !edit.letterDesign) {
    updated.letterDesign = { ...l.letterDesign, color: edit.color };
  }
  if (updated.side !== l.side) delete updated.group;
  const move =
    moveGroup && l.group &&
    (updated.x !== l.x || updated.y !== l.y) &&
    (Object.keys(edit) as (keyof Layer)[]).every((k) => k === 'x' || k === 'y' || l[k] === edit[k]);
  return {
    ...p,
    layers: p.layers.map((item) => {
      if (item === l) return updated;
      if (!move || item.group !== l.group || item.hidden || item.locked || item.side !== l.side) return item;
      return { ...item, x: item.x + updated.x - l.x, y: item.y + updated.y - l.y };
    }),
  };
}
// A shirt's full bounding box includes its sleeves. When moving a design
// between a trouser panel and a top, use the torso as the coordinate frame.
// Scale positions only, retaining every physical motif dimension.
function transferPanel(g: Garment, other: Garment, face: ReturnType<typeof ground>['face']) {
  const kind = models[g.model][1],
    target = models[other.model][1];
  if (
    (kind !== 'tee' && kind !== 'hoodie') ||
    (target !== 'bottom' && target !== 'jeans') ||
    g.photo ||
    g.photos?.[g.side]
  )
    return face;
  const [, , , , , , , style] = models[g.model];
  const noSleeves = style === 'tank' || style === 'strap';
  return { x: face.x, y: face.y + 0.08 * face.h, w: face.w * (noSleeves ? 0.8 : 0.54), h: face.h * 0.78 };
}
// Grouping, an HTV source and its linked contours can overlap. Form their
// connected components on each face, including hidden members. One component
// gets one translation in mm, even across two garment zones.
function transferUnits(p: Project) {
  const units = new Map<string, Layer[]>(p.layers.map(l => [l.id, [l]]));
  const join = (a: Layer, b: Layer) => {
    if (a.side !== b.side || a.kind === 'fabric' || b.kind === 'fabric') return;
    const left = units.get(a.id)!, right = units.get(b.id)!;
    if (left === right) return;
    const together = [...left, ...right];
    for (const member of together) units.set(member.id, together);
  };
  for (const a of p.layers) {
    for (const b of p.layers) {
      if ((a.group && a.group === b.group) || a.outlineLink?.source === b.id) join(a, b);
    }
  }
  for (const source of p.registration?.sources ?? []) {
    const members = p.layers.filter(l => l.side === source.side && source.ids.includes(l.id));
    for (const l of members.slice(1)) join(members[0], l);
  }
  return new Set(units.values());
}

export function moveToModel(p: Project, garment: Garment, mode?: 'auto'|'relative'|'exact'): Project {
  const moved = new Map<string, Layer>();
  for (const members of transferUnits(p)) {
    const first = members[0], side = first.side;
    const a = ground({ ...p.garment, side });
    const b = ground({ ...garment, side });
    if (first.kind === 'fabric') {
      moved.set(first.id, { ...first, x: b.face.x, y: b.face.y, width: b.face.w });
      continue;
    }
    const locked = members.some(l => l.locked);
    if (locked && !mode) continue;
    const { x, y } = bounds(members);
    let dx: number, dy: number;
    if (mode === 'exact' || locked) {
      const start = garmentOrigin(a.face), end = garmentOrigin(b.face);
      dx = end.x - start.x;
      dy = end.y - start.y;
    } else {
      const match = mode === 'auto' && Object.keys(a.zones).filter(id => {
        const [,cx,cy,w,h] = a.zones[id];
        return id !== 'free' && b.zones[id] && Math.abs(x-cx)<=w/2 && Math.abs(y-cy)<=h/2;
      }).sort((i,j) => a.zones[i][3]*a.zones[i][4] - a.zones[j][3]*a.zones[j][4])[0];
      if (match) {
        dx = b.zones[match][1] - a.zones[match][1];
        dy = b.zones[match][2] - a.zones[match][2];
      } else {
        const from = transferPanel({ ...p.garment, side }, garment, a.face);
        const to = transferPanel({ ...garment, side }, p.garment, b.face);
        dx = to.x + ((x - from.x) * to.w) / from.w - x;
        dy = to.y + ((y - from.y) * to.h) / from.h - y;
      }
    }
    // A pair mirrors around the garment axis. Translating only its primary
    // by dx would move the second half in the opposite direction.
    if (members.length > 1 && members.some(l => l.pair)) dx = b.face.x - a.face.x;
    for (const l of members) moved.set(l.id, { ...l, x: l.x + dx, y: l.y + dy });
  }
  return { ...p, garment, layers: p.layers.map(l => moved.get(l.id) ?? l) };
}

type History = { past: Project[]; present: Project; next: Project[] };
export const historyOf = (present: Project): History => ({ past: [], present, next: [] });
export const commit = (h: History, present: Project): History =>
  present === h.present ? h : { past: [...h.past.slice(-49), h.present], present, next: [] };
export const past = (h: History): History =>
  !h.past.length
    ? h
    : { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], next: [h.present, ...h.next] };
export const next = (h: History): History =>
  !h.next.length ? h : { past: [...h.past, h.present], present: h.next[0], next: h.next.slice(1) };

// The file is data only. No links, SVG fragments, styles or model responses are executed.
export function parseProject(raw: string): Project {
  if (!fitsProjectText(raw)) throw Error('Projektfilen är för stor.');
  return validateProject(JSON.parse(raw));
}

// Run before committing a change. Do not replace a good draft with one the reader would reject.
export function checkEditableProject(p: Project) {
  validateProject(p, true);
  if (!fitsProjectFile(p))
    throw Error('Projektet skulle bli för stort att öppna. Spara en kopia och dela upp arbetet.');
}

export function fitsProjectFile(p: Project) {
  return fitsProjectText(JSON.stringify(p));
}

export function fitsProjectText(raw: string) {
  return raw.length <= 25_000_000 &&
    (raw.length < 8_333_333 || new TextEncoder().encode(raw).length <= 25_000_000);
}

// The new draft has its own key even when a suffix would exceed the file limit.
export function restoredProject(p: Project): Project {
  const label = p.name.slice(0, 54).replace(/[\uD800-\uDBFF]$/, '');
  const copy = { ...p, name: projectName(label + ' · återställd') };
  return fitsProjectFile(copy) ? copy : p;
}

function validateProject(p: Project, editing = false): Project {
  function check(ok: unknown): asserts ok {
    if (!ok) throw Error('Ogiltig projektfil. Välj en sparad Studio 3-fil.');
  }
  const num = (v: number, min = -3000, max = 3000) => Number.isFinite(v) && v >= min && v <= max;
  const xy = (v: Point) => v && num(v.x) && num(v.y);
  const color = (v: string) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
  const side = (s: string) => s === 'front' || s === 'back';
  check(
    p?.format === 'studio3.1' &&
      typeof p.name === 'string' &&
      p.name.length <= 72 &&
      Array.isArray(p.layers) &&
      p.layers.length <= 160
  );
  const g = p.garment;
  check(
    g &&
      side(g.side) &&
      color(g.tone) &&
      Object.hasOwn(models, g.model) &&
      sizeFor(g.model, g.size) === g.size
  );
  check(!g.measurement || measured(g.measurement));
  check(
    !g.photo ||
      (typeof g.photo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(g.photo))
  );
  check(validGarmentExtras(g));
  if(p.panels!==undefined)validateLayout(p.panels);
  if(p.curved!==undefined)validatePattern(p.curved);
  if(p.registration!==undefined)validateRegistration(p.registration);
  const ids = new Set<string>();
  let count = 0;
  for (const l of p.layers) {
    check(l && typeof l.id === 'string' && /^l[0-9]{1,8}$/.test(l.id) && !ids.has(l.id));
    ids.add(l.id);
    check(
      typeof l.name === 'string' &&
        l.name.length < 300 &&
        ['recipe', 'text', 'shape', 'stroke', 'dots', 'fabric'].includes(l.kind)
    );
    check(
      xy(l) &&
        side(l.side) &&
        num(l.width, 0.01, 5000) &&
        num(l.rotation, -360, 360) &&
        num(l.extra, 0, 50) &&
        num(l.seed, 1, 999999) &&
        num(l.limit, 1, 40000) &&
        ['stone', 'vinyl'].includes(l.material)
    );
    check(
      l.group === undefined ||
        (typeof l.group === 'string' && /^g[0-9]{1,8}$/.test(l.group) && l.kind !== 'fabric')
    );
    check([l.locked, l.hidden, l.pair, l.flip].every((v) => typeof v === 'boolean'));
    if(l.neckLabel!==undefined)check(typeof l.neckLabel==='boolean');
    if(l.sleeveArc!==undefined)check(typeof l.sleeveArc==='boolean');
    if (l.letterDesign !== undefined) {
      check(l.kind === 'dots' && l.material === 'stone' && !l.repeat);
      validateLetterDesign(l.letterDesign);
      count += l.letterDesign.glyphs.reduce((n, g) => n + g.points.length, 0);
    }
    if(l.repeat!==undefined){
      check(l.kind==='dots'&&l.material==='stone');
      validateRepeat(l.repeat);
      count+=l.repeat.master.length+l.repeat.guide.length;
    }
    if(l.outlineLink!==undefined)validateOutlineLink(l.outlineLink);
    if(l.punch!==undefined){
      check(l.kind==='dots'&&l.material==='stone');
      count+=validatePunch(l.punch);
    }
    if (l.protection !== undefined)
      check((l.kind === 'fabric' || l.kind === 'dots') && validProtection(l.protection));
    if (l.drawing !== undefined) {
      check((l.kind === 'stroke' || l.kind === 'dots') && validDrawing(l.drawing));
      count += l.drawing.points.length + l.drawing.guards.length + (l.drawing.original?.length ?? 0);
    }
    if (l.tracking !== undefined)
      check(l.kind === 'text' && l.font !== arabicFont && num(l.tracking, -4, 30));
    if (l.textPath !== undefined) {
      check(l.kind === 'text' && !l.curve && validTextPath(l.textPath));
      count += l.textPath.length;
    }
    check(Object.hasOwn(holes, l.ss) && color(l.color) && color(l.accent));
    check(typeof l.style === 'string' && (Object.hasOwn(fills, l.style) || Object.hasOwn(brushes, l.style)));
    if (l.kind === 'recipe')
      check(l.recipe && JSON.stringify(cleanRecipe(l.recipe)) === JSON.stringify(l.recipe));
    if (l.kind === 'dots') check(Array.isArray(l.dots) && l.dots.length > 0);
    if (
      l.font === arabicFont ||
      ((l.kind === 'dots' || l.kind === 'text') && typeof l.text === 'string' && isArabic(l.text))
    ) {
      check(l.font === arabicFont && ((l.kind === 'text' && !l.dots) || l.kind === 'dots'));
      check(typeof l.text === 'string' && isArabicName(l.text));
      check(
        Array.isArray(l.rings) && l.rings.length && l.rings.every((r) => Array.isArray(r) && r.length >= 3)
      );
    }
    if (['text', 'stroke', 'shape'].includes(l.kind)) check(l.rings?.length);
    if (l.kind === 'text')
      check(
        typeof l.text === 'string' &&
          l.text.length <= 64 &&
          typeof l.font === 'string' &&
          (l.font === arabicFont || Object.hasOwn(fonts, l.font) || localId(l.font)) &&
          num(l.curve ?? 0, -70, 70)
      );
    if (l.material === 'vinyl') check(l.kind === 'shape' || l.kind === 'text');
    if (l.rings) {
      check(Array.isArray(l.rings) && l.rings.length <= 2048);
      for (const r of l.rings) {
        check(Array.isArray(r) && r.length && r.every(xy));
        count += r.length;
      }
    }
    if (l.exclusions)
      check(Array.isArray(l.exclusions) && l.exclusions.length <= 40000 && l.exclusions.every(xy));
    if (l.pattern !== undefined) {
      check((l.kind === 'dots' || l.kind === 'shape') && validPattern(l.pattern, holes));
      count += (l.pattern.frame.guide?.length ?? 0) + (l.pattern.boundary?.length ?? 0);
    }
    if (l.dots) {
      check(
        Array.isArray(l.dots) &&
          l.dots.every((d) => xy(d) && num(d.d, 0.5, 12) && color(d.color) && Object.hasOwn(holes, d.ss) && (d.fixedColor === undefined || d.fixedColor === true))
      );
      count += l.dots.length;
    }
    if (editing && count > 160000)
      throw Error('Högst 160 000 punkter per projekt. Förenkla texten eller dela upp arbetet i två projekt.');
    check(count <= 160000);
  }
  return p;
}
