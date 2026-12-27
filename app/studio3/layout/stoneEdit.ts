import { editStones, marked } from '../crystal/propose';
import type { Edit } from '../crystal/commands';
import { lockedFillError } from '../changeGuard';
import { add, alter, checkEditableProject, holes, type Point, type Project } from '../project';
import { assemble, type Entry, type Scene } from '../scene';

export type StoneEdit = Pick<Edit, 'color' | 'ss' | 'keep' | 'budget' | 'isolated' | 'remove'> & {
  offset?: Point;
};

export function pickedStones(entry: Entry, region?: Point[], index?: number) {
  return region ? marked(entry, region) : index === undefined ? undefined : new Set([index]);
}

export const needsCopy = ({ layer }: Entry) => layer.kind !== 'dots' || !!layer.pattern || !!layer.drawing || !!layer.repeat || !!layer.letterDesign;

function nudge(entry: Entry, chosen: ReadonlySet<number>, offset: Point) {
  const angle = (Math.PI * entry.layer.rotation) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const x = (offset.x * cos + offset.y * sin) * (entry.layer.flip ? -1 : 1);
  const y = offset.y * cos - offset.x * sin;
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Kontrollera förflyttningen.');
  const local = entry.local.map((d, i) => (chosen.has(i) ? { ...d, x: d.x + x, y: d.y + y } : d));
  return { ...entry, local };
}

/** Preview against the whole active face. A hidden source preserves editable recipes and drawings. */
export function stoneChange(
  p: Project,
  scene: Scene,
  id: string,
  selected: ReadonlySet<number> | undefined,
  edit: StoneEdit
) {
  const entry = scene.entries.find((e) => e.layer.id === id);
  if (
    !entry ||
    !p.layers.includes(entry.layer) ||
    entry.layer.side !== p.garment.side ||
    entry.layer.hidden ||
    entry.layer.locked ||
    entry.layer.material !== 'stone' ||
    !entry.local.length
  )
    throw Error('Välj ett synligt och olåst strasslager på den här sidan.');
  if (selected && (!selected.size || [...selected].some((i) => !entry.local[i])))
    throw Error('Markeringen är tom eller har ändrats. Ringa in stenar på nytt.');
  if (edit.ss !== undefined && !Object.hasOwn(holes, edit.ss)) throw Error('Okänd stenstorlek.');
  if (edit.offset && !selected) throw Error('Markera en eller flera stenar att flytta.');
  const source = selected && edit.offset ? nudge(entry, selected, edit.offset) : entry;
  const changed = editStones(source, edit, selected);
  changed.protection = entry.layer.protection;
  changed.pattern = undefined;
  changed.repeat = undefined;
  changed.letterDesign = undefined;
  changed.punch = entry.layer.punch;
  const copy = needsCopy(entry);
  let next = copy
    ? add(alter(p, id, { hidden: true }), [{ ...changed, name: changed.name.slice(0, 270) + ' · stenar' }])
    : alter(p, id, changed);
  const target = copy ? next.layers.at(-1)!.id : id;
  // add() ungroups duplicates, but this layer takes the place of a hidden original.
  if (copy && entry.layer.group) next = alter(next, target, { group: entry.layer.group });
  checkEditableProject(next);
  const after = assemble(next);
  const result = after.entries.find((e) => e.layer.id === target);
  if (!result) throw Error(after.errors[0] ?? 'Kunde inte beräkna ändringen.');
  if (
    entry.dots.length === result.dots.length &&
    entry.dots.every((dot, i) => {
      const next = result.dots[i];
      return (
        dot.ss === next.ss &&
        dot.color.toLowerCase() === next.color.toLowerCase() &&
        dot.d === next.d &&
        Math.hypot(dot.x - next.x, dot.y - next.y) < 1e-6
      );
    })
  )
    throw Error('Urvalet ser redan ut så. Välj en annan ändring.');
  const blocked =
    lockedFillError(p, next, scene, after) ??
    (after.issueIds.has(target) || [...after.issueIds].some((key) => !scene.issueIds.has(key))
      ? after.errors[0]
      : undefined);
  return { p: next, id: target, entry: result, blocked };
}
