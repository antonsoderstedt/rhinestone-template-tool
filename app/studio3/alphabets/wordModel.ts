import { followWord, splitGlyphs, type Seam, type Part } from '@/src/lib/rhinestone-engine/studio3/wordSeam';
import type { LetterDot } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { lockedFillError } from '../changeGuard';
import {
  add,
  alter,
  checkEditableProject,
  layerBase,
  matrixPoint,
  type Layer,
  type Project,
  type Point,
  type Stone,
} from '../project';
import { assemble, dotBounds } from '../scene';
import { validateLetterDesign, type LetterDesign } from './data';
import { studioColor } from './studioFonts';

export type WordInput = { p: Project; id: string; design: LetterDesign; parts: Part[]; dots: LetterDot[] };
export function coloredDots(input: WordInput): Stone[] {
  return input.dots.map((v) => ({
    x: v.x,
    y: v.y,
    d: v.d,
    ss: v.ss,
    color: studioColor(v, input.design.color),
    ...(v.channel ? {fixedColor: true as const} : {}),
  }));
}
function select({ p, id, design, dots }: WordInput) {
  if (design.mode === 'warp' || design.layout !== 'word' || !design.word.trim())
    throw Error('Välj ett strassord.');
  validateLetterDesign(design);
  if (design.budget && dots.length > design.budget)
    throw Error('Texten går över stenbudgeten. Ändra budget eller text.');
  const target = p.layers.find((l) => l.id === id && l.letterDesign);
  if (
    target &&
    (target.hidden ||
      target.locked ||
      target.side !== p.garment.side ||
      target.material !== 'stone' ||
      target.kind !== 'dots' ||
      target.outlineLink)
  )
    throw Error('Välj ett synligt och olåst bokstavslager på den här sidan.');
  return target;
}
function frame(input: WordInput, origin: Point, source?: Layer) {
  return { ...(source ?? layerBase('dots', input.design.word, { side: input.p.garment.side })), ...origin };
}
function group(frame: Layer, points: Stone[], name: string) {
  const b = dotBounds(points);
  return {
    ...frame,
    name,
    ...matrixPoint(frame, b),
    ss: points[0].ss,
    width: b.w,
    limit: points.length,
    color: points[0].color,
    dots: points.map((q) => ({ ...q, x: q.x - b.x, y: q.y - b.y })),
  };
}
function inspect(original: Project, p: Project, ids: string[]) {
  checkEditableProject(p);
  const scene = assemble(p);
  const before = assemble(original);
  const problem = lockedFillError(original, p, before, scene);
  const blocked =
    problem ??
    (ids.some((k) => scene.issueIds.has(k)) || [...scene.issueIds].some((k) => !before.issueIds.has(k))
      ? scene.errors[0] || 'Kontrollera placeringen på plagget.'
      : undefined);
  const count = scene.dots.filter((d) => ids.includes(d.owner)).length;
  if (!count) throw Error('Förslaget saknar stenar. Flytta ordet eller prova en annan söm.');
  return { p, id: ids[0], ids, scene, count, blocked };
}
export function seamProposal(input: WordInput, seam: Seam, origin: Point, hideGuide?: string, scale = 1) {
  const { p, design, parts } = input;
  if (design.word.includes('\n')) throw Error('Välj en textrad per söm.');
  if (design.bend) throw Error('Sätt Böjning till 0° innan du följer sömmen.');
  const target = select(input);
  let next = p;
  const parent = frame(input, origin, target);
  if (hideGuide) {
    const source = p.layers.find((l) => l.id === hideGuide);
    if (
      !source ||
      source === target ||
      source.locked ||
      source.hidden ||
      source.side !== p.garment.side ||
      source.pair ||
      source.material !== 'stone' ||
      (source.kind !== 'stroke' && !source.drawing)
    )
      throw Error('Välj ett synligt, olåst penseldrag utan spegling.');
    next = alter(p, source.id, { hidden: true });
    // A selected stroke is already in world coordinates.
    parent.rotation = 0;
    parent.flip = false;
  }
  const trial = followWord(coloredDots(input), parts, seam);
  const b = dotBounds(trial.dots);
  // Persist the path in the word's local frame. On reopening, moving and
  // rotating, recompute relative to that frame, including palette channels.
  const saved = { ...seam, guide: seam.guide.map((q) => ({ x: q.x - b.x, y: q.y - b.y })) };
  const layer = {
    ...group(parent, trial.dots, design.word),
    color: design.color,
    letterDesign: { ...design, seam: saved },
  };
  // A name list reuses the layer transform after reflowing each word on
  // the local guide. Scale the centres about the origin, never the holes.
  if (scale !== 1) {
    const d = trial.dots[0].d;
    layer.width = d + (layer.width - d) * scale;
    layer.x = origin.x + (layer.x - origin.x) * scale;
    layer.y = origin.y + (layer.y - origin.y) * scale;
  }
  next = target
    ? { ...next, layers: next.layers.map((l) => (l === target ? layer : l)) }
    : add(next, [layer]);
  const review = inspect(p, next, [target?.id ?? next.layers.at(-1)!.id]);
  return {
    ...review,
    trial,
    blocked: trial.bad.length
      ? trial.bad.length + ' stenar ligger för tätt. Öka teckenavståndet eller räta ut sömmen.'
      : review.blocked,
  };
}
export function splitProposal(input: WordInput, origin: Point) {
  const { p, parts, design } = input;
  const target = select(input);
  if (parts.length < 2) throw Error('Skriv minst två tecken för att dela ordet.');
  if (target && JSON.stringify(target.letterDesign) !== JSON.stringify(design))
    throw Error('Uppdatera texten på plagget innan du delar upp den.');
  if (p.layers.length + parts.length > 160)
    throw Error('Det blir fler än 160 lager. Dela upp projektet först.');
  // Read the rendered occurrences in the original local coordinates. This
  // preserves manual layer scale, flip, rotation, pairs and colours exactly.
  const entered = target ? assemble(p).entries.find((e) => e.layer === target)?.local : coloredDots(input);
  if (!entered?.length) throw Error('Kunde inte hämta de aktuella bokstäverna.');
  const box = dotBounds(entered);
  const parent = target ?? frame(input, { x: origin.x - box.x, y: origin.y - box.y });
  const pieces = splitGlyphs(entered, parts).map(({ character, dots }, i) => {
    const layer = group(parent, dots, i + 1 + ' · ' + character);
    delete layer.letterDesign;
    return layer;
  });
  const next = add(target ? alter(p, target.id, { hidden: true }) : p, pieces);
  return inspect(
    p,
    next,
    next.layers.slice(-parts.length).map((l) => l.id),
  );
}
