import { alter, bounds, checkEditableProject, type Layer, type Project } from '../project';
import { assemble, dotBounds } from '../scene';

type Axis = 'x' | 'y';
export type Arrangement =
  | { type: 'align'; axis: Axis; edge: -1 | 0 | 1 }
  | { type: 'space'; axis: Axis; gap?: number }
  | { type: 'mirror'; axis: Axis }
  | { type: 'order'; front: boolean }
  | { type: 'shift'; x: number; y: number }
  | { type: 'group' | 'ungroup' };

export function movable(p: Project, l: Layer) {
  return !l.locked && !l.hidden && l.side === p.garment.side && l.kind !== 'fabric';
}
export function groupMembers(p: Project, id: string) {
  const group = p.layers.find((l) => l.id === id)?.group;
  return p.layers.filter((l) => movable(p, l) && (group ? l.group === group : l.id === id)).map((l) => l.id);
}
function newGroup(p: Project) {
  const used = new Set(p.layers.map((l) => l.group));
  let i = 1;
  while (used.has('g' + i)) i++;
  return 'g' + i;
}
export function sizeShape(p: Project, id: string, width: number, height: number) {
  const l = p.layers.find((l) => l.id === id);
  if (!l || !movable(p, l) || l.kind !== 'shape' || !l.rings || l.dots || l.pattern)
    throw Error('Välj en olåst form.');
  const b = bounds(l.rings.flat());
  if (!b.w || !b.h || !(width >= 5 && height >= 5 && width <= 1200 && height <= 1200))
    throw Error('Välj mått mellan 5 och 1 200 mm.');
  const rings = l.rings.map((r) =>
    r.map((t) => ({ x: ((t.x - b.x) * width) / b.w, y: ((t.y - b.y) * height) / b.h }))
  );
  const result = alter(p, id, { rings, width });
  checkEditableProject(result);
  return result;
}

// Use the primary copy for alignment. The linked copy reflects its movement across the garment.
export function arrange(p: Project, ids: readonly string[], op: Arrangement): Project {
  const selected = new Set(ids);
  const layers = p.layers.filter((l) => selected.has(l.id));
  if (!layers.length || layers.length !== selected.size || layers.some((l) => !movable(p, l)))
    throw Error('Välj synliga, olåsta motiv på samma sida.');
  if (layers.length < 2 && ['group', 'space', 'align'].includes(op.type))
    throw Error('Välj minst två lager.');
  if (op.type === 'order') {
    const rest = p.layers.filter((l) => !selected.has(l.id));
    return { ...p, layers: op.front ? [...rest, ...layers] : [...layers, ...rest] };
  }
  const patches = new Map<string, Partial<Layer>>();
  if (op.type === 'space' || op.type === 'align') {
    const k = op.axis;
    const entries = assemble(p).entries.filter((e) => selected.has(e.layer.id));
    const boxes = entries.map((e) => {
      const box =
        e.layer.material === 'stone'
          ? dotBounds(e.dots.slice(0, e.local.length))
          : bounds(e.vinyl[0]?.rings.flat() ?? []);
      if (!box.w || !box.h) throw Error('Ett valt lager saknar synligt motiv.');
      const length = k === 'x' ? box.w : box.h;
      return { id: e.layer.id, pos: e.layer[k], center: box[k], start: box[k] - length / 2, length };
    });
    if (boxes.length !== layers.length) throw Error('Kontrollera de valda lagren.');
    if (op.type === 'align') {
      const at = (b: (typeof boxes)[number]) => b.center + (op.edge * b.length) / 2;
      const anchor = at(boxes.find((b) => b.id === ids[0])!);
      for (const b of boxes) if (b.id !== ids[0]) patches.set(b.id, { [k]: b.pos + anchor - at(b) });
    } else {
      boxes.sort((a, b) => a.start - b.start);
      const last = boxes[boxes.length - 1];
      let cursor = boxes[0].start;
      const gap =
        op.gap ??
        (last.start + last.length - cursor - boxes.reduce((s, b) => s + b.length, 0)) / (boxes.length - 1);
      if (!Number.isFinite(gap) || gap < 0)
        throw Error('Öka avståndet mellan de yttersta motiven eller välj ett fast mellanrum.');
      for (const b of boxes) {
        patches.set(b.id, { [k]: b.pos + cursor - b.start });
        cursor += b.length + gap;
      }
    }
  } else {
    const group = op.type === 'group' ? newGroup(p) : undefined;
    for (const l of layers) {
      if (op.type === 'mirror')
        patches.set(l.id, { flip: !l.flip, rotation: ((op.axis === 'x' ? 0 : 180) - l.rotation) % 360 });
      else if (op.type === 'shift') patches.set(l.id, { x: l.x + op.x, y: l.y + op.y });
      else patches.set(l.id, { group });
    }
  }
  const result = {
    ...p,
    layers: p.layers.map((l) => (patches.has(l.id) ? { ...l, ...patches.get(l.id) } : l)),
  };
  checkEditableProject(result);
  return result;
}
