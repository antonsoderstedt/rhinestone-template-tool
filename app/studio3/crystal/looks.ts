import { models } from '../../../studio2/wardrobe';
import { lockedFillError } from '../changeGuard';
import { add, checkEditableProject, nice, type Project } from '../project';
import { assemble } from '../scene';
import { hoodieArt, legArt, looks } from './looksArt';
import type { Context, Proposal } from './propose';

export type LookKind = 'legs' | 'hoodie';

export function lookLabels(kind: LookKind): string[] {
  return looks[kind].map(({ title }) => title);
}

export function lookSupports(p: Project, kind: LookKind): boolean {
  const model = models[p.garment.model];
  if (kind === 'hoodie') return model?.[1] === 'hoodie';
  return (model?.[1] === 'jeans' || model?.[1] === 'bottom') && !['shorts', 'skirt'].includes(model[7]);
}

// The model may suggest colours. Only the local, bounded artwork defines layers,
// geometry and materials. Proposals retain the open garment, including photos.
export function composeLook(ctx: Context, kind: LookKind, index = 0, palette?: string[]): Proposal {
  const { p } = ctx;
  if (ctx.region) throw Error('Avsluta markeringen först för att se förslag på hela plagget.');
  const hoodie = kind === 'hoodie';
  if (!lookSupports(p, kind))
    throw Error(hoodie ? 'Välj en hoodie under Plagg.' : 'Välj långbyxor under Plagg.');
  const design = looks[kind][index];
  if (!Number.isInteger(index) || !design) throw Error('Välj ett av förslagen i listan.');
  const input = Array.isArray(palette)
    ? palette.slice(0, 6).filter((c) => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c))
    : [];
  const colors = design.colors.map((c, i) => input[i] ?? c);
  const items = hoodie ? hoodieArt(p, index, colors) : legArt(ctx, index, colors);
  const retained = hoodie ? p.layers.filter((l) => l.locked || l.hidden) : p.layers;
  if (retained.length + items.length > 160)
    throw Error('Förslaget skulle ge fler än 160 lager. Spara en kopia och frigör plats först.');
  // Allocate IDs against the complete original so no new layer can be mistaken
  // for an existing layer, even when the proposal replaces most of the artwork.
  const added = add(p, items).layers.slice(p.layers.length);
  const next = { ...p, layers: [...retained, ...added] };
  checkEditableProject(next);

  const side = p.garment.side;
  const otherSide = side === 'back' ? 'front' : 'back';
  const scene = assemble(next);
  const other = hoodie ? assemble({ ...next, garment: { ...p.garment, side: otherSide } }) : undefined;
  const placement = (s: typeof side, problem?: string) =>
    problem && (s === 'front' ? 'Framsida · ' : 'Baksida · ') + problem;
  const blocked =
    lockedFillError(p, next, ctx.scene, scene) ??
    placement(side, scene.errors[0]) ??
    placement(otherSide, other?.errors[0]);
  const replaced = p.layers.length - retained.length;
  const replacement = replaced === 1 ? 'ett synligt, olåst lager' : replaced + ' synliga, olåsta lager';
  const note = hoodie
    ? 'Fram, bak och på båda ärmarna. ' +
      (replaced ? 'Ersätter ' + replacement + '. ' : '') +
      'Låsta och dolda lager ligger kvar.'
    : 'Nya lager på båda byxbenen. Spegelparen följs åt när du redigerar. Befintliga motiv ligger kvar.';
  const count = scene.dots.length + (other?.dots.length ?? 0);
  return {
    p: next,
    scene,
    blocked,
    id: added.find((l) => l.side === side)!.id,
    note,
    change:
      design.title +
      ' · ' +
      added.length +
      ' nya lager · ' +
      nice(count, 0) +
      ' stenar ' +
      (hoodie ? 'totalt' : 'på sidan'),
  };
}
