import { paint } from '../alphabets/paint';
export { paint };
import { cleanRecipe } from '../../../studio2/atelierRecipes';
import { fitBend } from '../alphabets/bendFit';
import { placeLetters, planLetters, wordDots } from '../alphabets/build';
import { type LetterDesign, sources, sizes } from '../alphabets/data';
import { familyId } from '../alphabets/families';
import { arrange, sizeShape, type Arrangement } from '../layout/arrange';
import { combineLayers, type CombineMode } from '../layout/combine';
import { makeText } from '../lettering';
import { alter, resize, holes, nice, isArabic, type Project, type Layer } from '../project';
import { centreScale, dotBounds } from '../scene';
import { seamProposal } from '../alphabets/wordModel';

export type Edit =
  | { kind: 'style'; patch: Partial<Layer> }
  | { kind: 'paint'; color: string }
  | { kind: 'size'; width: number; height?: number }
  | { kind: 'text'; patch: Pick<Partial<Layer>, 'font' | 'tracking' | 'curve' | 'text'> }
  | { kind: 'letters'; design: LetterDesign; bend?: boolean }
  | { kind: 'arrange'; action: Arrangement }
  | { kind: 'combine'; mode: CombineMode };
export type Changes = { project: Project; id?: string; note?: string };

export function layerDesign(layer: Layer) {
  const d = layer.letterDesign;
  if (!d || d.seam) return d;
  return layer.dots && Math.abs(dotBounds(layer.dots).w - layer.width) > 0.01
    ? { ...d, widthOverride: layer.width }
    : d;
}
export function stoneChoices(layer: Layer): readonly string[] {
  const d = layer.letterDesign;
  if (layer.recipe) return ['SS6', 'SS10', 'SS16'];
  if (!d) return layer.dots ? [] : Object.keys(holes);
  if (familyId(d)) return ['SS10'];
  if (d.mode === 'registered')
    return sources.find((s) => s.id === d.source)?.sizes.filter((ss) => sizes.includes(ss)) ?? [];
  return sizes;
}
// Each preview is computed from the same immutable project. Only the confirmed
// result enters history, even after a long drag or a delayed font load.
export async function applyEdit(p: Project, ids: readonly string[], edit: Edit): Promise<Changes> {
  const layer = p.layers.find((l) => l.id === ids[0]);
  if (!layer || layer.locked || layer.hidden || layer.side !== p.garment.side)
    throw Error('Välj ett synligt, olåst lager.');
  const patch = (values: Partial<Layer>) => ({ project: alter(p, layer.id, values, false) });
  if (edit.kind === 'arrange') return { project: arrange(p, ids, edit.action) };
  if (edit.kind === 'combine') {
    const result = combineLayers(p, ids, edit.mode);
    return { project: result.p, id: result.id };
  }
  if (edit.kind === 'paint') {
    let project = p;
    for (const l of p.layers)
      if (ids.includes(l.id) && !l.hidden && !l.locked && l.side === p.garment.side)
        project = alter(project, l.id, paint(l, edit.color));
    return { project };
  }
  if (ids.length > 1) throw Error('Välj ett lager i taget.');
  switch (edit.kind) {
    case 'style':
      if (edit.patch.recipe) return patch({ ...edit.patch, recipe: cleanRecipe(edit.patch.recipe) });
      return patch(edit.patch);
    case 'size': {
      if (edit.height !== undefined) return { project: sizeShape(p, layer.id, edit.width, edit.height) };
      const sized = resize(layer, edit.width);
      if (!Number.isFinite(sized.width) || Math.abs(sized.width - edit.width) > 0.001)
        throw Error('Välj ett mått inom intervallet.');
      return patch({ width: sized.width });
    }
    case 'text': {
      const next = { ...layer, ...edit.patch };
      const text = next.text ?? '';
      const { name, rings, curve, font, textPath, tracking } = await makeText(
        text,
        next.width,
        next.font,
        next.curve,
        next.ss,
        next.textPath,
        isArabic(text) ? undefined : next.tracking
      );
      return patch({ name, text: name, rings, curve, font, textPath, tracking });
    }
    case 'letters': {
      const { design, plan, widened } = edit.bend
        ? await fitBend(edit.design)
        : { design: edit.design, plan: await planLetters(edit.design), widened: false };
      const seam = layer.letterDesign?.seam;
      if (seam) {
        if (plan.kind !== 'cards' || !layer.dots) throw Error('Öppna Strasstypsnitt för att ändra sömmen.');
        const scale = centreScale(
          layer.width,
          dotBounds(layer.dots).w,
          layer.dots.reduce((v, d) => Math.max(v, d.d), 0)
        );
        const review = seamProposal(
          { p, id: layer.id, design, parts: plan.parts, dots: plan.dots },
          seam,
          { x: layer.x, y: layer.y },
          undefined,
          scale
        );
        if (review.blocked) throw Error(review.blocked);
        return { project: review.p };
      }
      const result = await placeLetters(p, layer.id, design, plan);
      const width = dotBounds(wordDots(plan, design)).w;
      return {
        project: result.project,
        note: widened
          ? 'För att hålen ska gå fria blir texten ' + nice(width) + ' mm bred. Hålstorleken är oförändrad.'
          : undefined,
      };
    }
  }
}
