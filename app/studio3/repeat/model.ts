import { geometry } from '@/src/lib/rhinestone-engine/studio3/drawing';
import { editDrawing } from '../drawing/model';
import { repeatPattern, reSpace, type RepeatSpec } from '@/src/lib/rhinestone-engine/studio3/repeat';
import { lockedFillError } from '../changeGuard';
import {
  add,
  alter,
  arabicFont,
  gap,
  holes,
  checkEditableProject,
  layerBase,
  matrixPoint,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from '../project';
import { assemble, dotBounds, type Scene } from '../scene';

export const modes = { copies: 'Mönsterdel', row: 'Stenrad', board: 'Schack', scatter: 'Strössel' };
export const routes = {
  neck: 'V-ringning',
  ring: 'Krans',
  tile: 'Mönsterruta',
  line: 'Rak linje',
  curve: 'Båge',
  guide: 'Egen bana',
};
type Product = ReturnType<typeof repeatPattern>;
function editable(p: Project, id: string) {
  const l = p.layers.find((l) => l.id === id);
  if (
    !l ||
    l.hidden ||
    l.locked ||
    l.side !== p.garment.side ||
    l.material !== 'stone' ||
    l.kind === 'fabric'
  )
    throw Error('Välj ett synligt, olåst strasslager på den här sidan.');
  return l;
}
function centered(dots: Stone[]) {
  const b = dotBounds(dots);
  return dots.map((d) => ({ x: d.x - b.x, y: d.y - b.y, d: d.d, color: d.color, ss: d.ss }));
}
export function captureMaster(p: Project, ids: string[], scene = assemble(p)) {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('Välj minst ett källager.');
  const points: Stone[] = [];
  for (const id of ids) {
    const layer = editable(p, id);
    if (layer.punch || layer.protection || layer.outlineLink)
      throw Error('Välj ett lager utan skyddsyta eller koppling till vinyl.');
    const entry = scene.entries.find((e) => e.layer === layer);
    if (!entry?.local.length) throw Error('Ett källager saknar stenar. Välj ett annat.');
    if (points.length + entry.local.length > 10000)
      throw Error('Använd högst 10 000 stenar i en mönsterdel.');
    // Capture one instance of each layer. A displayed mirror pair remains
    // a property of its source, independent of the repeated master.
    for (const d of entry.local) points.push({ ...d, ...matrixPoint(layer, d) });
  }
  return centered(points);
}

function check(old: Project, next: Project, id: string, ids = [id]) {
  checkEditableProject(next);
  const scene = assemble(next);
  const before = assemble(old);
  const target = scene.entries.find((e) => e.layer.id === id);
  const blocked =
    lockedFillError(old, next, before, scene) ??
    (!target ||
    ids.some((k) => scene.issueIds.has(k)) ||
    Array.from(scene.issueIds).some((k) => !before.issueIds.has(k))
      ? scene.errors.join(' ') || 'Förslaget kan inte placeras här.'
      : undefined);
  return { p: next, id, scene, ids, blocked };
}
function packed(layer: Layer, pts: Stone[], repeat?: RepeatSpec): Layer {
  const b = dotBounds(pts);
  if (!pts.length || Math.max(b.w, b.h) > 1200)
    throw Error('Mönstret måste ha minst en sten och högst 1 200 mm i varje riktning.');
  return {
    ...layer,
    dots: centered(pts),
    width: b.w,
    ss: pts[0].ss,
    color: pts[0].color,
    limit: pts.length,
    repeat,
  };
}
function equivalent(l: Layer, result: Product) {
  const b = dotBounds(result.dots);
  const points = l.dots;
  return (
    l.width === b.w &&
    points?.length === result.dots.length &&
    l.limit >= points.length &&
    result.dots.every(({ x, y, ss, d, color }, i) => {
      const other = points[i];
      return (
        d === other.d &&
        ss === other.ss &&
        color === other.color &&
        Math.hypot(other.x - (x - b.x), other.y - (y - b.y)) < 1e-6
      );
    })
  );
}
export type Alignment = 'center' | 'first' | 'last';
export function alignedPoint(layer: Layer, product: Product, align: Alignment) {
  const anchor =
    align === 'first' ? product.anchors[0] : align === 'last' ? product.anchors.at(-1) : undefined;
  if (!anchor) return { x: layer.x, y: layer.y };
  const b = dotBounds(product.dots);
  return matrixPoint(layer, { x: anchor.x - b.x, y: anchor.y - b.y });
}
export function previewRepeat(
  p: Project,
  r: RepeatSpec,
  origin: Point,
  updateId?: string,
  hideGuide?: string,
  align: Alignment = 'center',
) {
  const source = updateId ? editable(p, updateId) : undefined;
  if (source && !source.repeat) throw Error('Välj ett sparat mönster att ändra.');
  const product = repeatPattern(r);
  const title = modes[r.mode] + (r.mode === 'copies' || r.mode === 'row' ? ' · ' + routes[r.route] : '');
  const layer = packed(
    { ...(source ?? layerBase('dots', title)), x: origin.x, y: origin.y, side: p.garment.side },
    product.dots,
    r,
  );
  const anchor = alignedPoint(layer, product, align);
  layer.x += origin.x - anchor.x;
  layer.y += origin.y - anchor.y;
  let next = p;
  if (hideGuide) {
    const guide = editable(p, hideGuide);
    if ((guide.kind !== 'stroke' && !guide.drawing) || guide.pair || guide.id === updateId)
      throw Error('Välj ett fristående penseldrag utan spegling.');
    next = alter(next, hideGuide, { hidden: true });
  }
  next = source
    ? { ...next, layers: next.layers.map((v) => (v === source ? layer : v)) }
    : add(next, [layer]);
  const test = check(p, next, source?.id ?? next.layers.at(-1)!.id);
  const stale = !!source?.repeat && !equivalent(source, repeatPattern(source.repeat));
  return {
    ...test,
    product,
    layer,
    stale,
    blocked: product.bad.length
      ? product.bad.length + ' stenar ligger för tätt. Öka avstånden eller minska storleken.'
      : test.blocked,
  };
}

// Recentring a reduced set must leave world positions unchanged, including
// rotations, flips and paired designs. A released layer has no recipe.
export function detachSlot(p: Project, id: string, slot: number) {
  const layer = editable(p, id);
  const spec = layer.repeat;
  if (!spec || spec.mode !== 'copies') throw Error('Välj ett lager med länkade kopior.');
  const product = repeatPattern(spec);
  if (!equivalent(layer, product) || product.bad.length)
    throw Error('Stenarna har ändrats. Granska mönstret och uppdatera lagret först.');
  if (!Number.isInteger(slot) || !product.slots.includes(slot)) throw Error('Den kopian är inte länkad.');
  const all = dotBounds(product.dots);
  function portion(dots: Stone[], detached: boolean) {
    if (!dots.length) throw Error('Minst en kopia ska vara länkad till grundformen.');
    const b = dotBounds(dots);
    const origin = matrixPoint(layer, { x: b.x - all.x, y: b.y - all.y });
    const l = detached
      ? layerBase('dots', 'Frigjord kopia ' + (slot + 1), {
          side: layer.side,
          rotation: layer.rotation,
          flip: layer.flip,
          pair: layer.pair,
          neckLabel: layer.neckLabel,
          protection: layer.protection,
          punch: layer.punch,
        })
      : layer;
    return packed(
      { ...l, ...origin },
      dots,
      detached ? undefined : { ...spec!, detached: [...spec!.detached, slot] },
    );
  }
  const kept = portion(
    product.dots.filter((_, i) => product.slots[i] !== slot),
    false,
  );
  const free = portion(
    product.dots.filter((_, i) => product.slots[i] === slot),
    true,
  );
  const next = add({ ...p, layers: p.layers.map((l) => (l === layer ? kept : l)) }, [free]);
  return check(p, next, next.layers.at(-1)!.id, [id, next.layers.at(-1)!.id]);
}
export function previewSpacing(p: Project, id: string, ss: string) {
  const l = editable(p, id);
  if (l.font === arabicFont || l.outlineLink)
    throw Error('Använd text- eller konturverktyget för det här lagret.');
  const entry = assemble(p).entries.find((e) => e.layer === l);
  if (!entry?.local.length) throw Error('Inga stenar att jämföra.');
  const spread = reSpace(entry.local, ss);
  const center = matrixPoint(l, dotBounds(spread.proposed));
  const copy = packed(
    layerBase('dots', l.name.slice(0, 240) + ' · ' + ss, {
      ...center,
      side: l.side,
      rotation: l.rotation,
      flip: l.flip,
      pair: l.pair,
      neckLabel: l.neckLabel,
      protection: l.protection,
      punch: l.punch,
    }),
    spread.proposed,
  );
  const next = add(alter(p, id, { hidden: true }), [copy]);
  const fresh = next.layers.at(-1)!;
  const candidate = l.group ? alter(next, fresh.id, { group: l.group }) : next;
  return {
    ...check(p, candidate, fresh.id),
    ...spread,
    before: dotBounds(entry.local),
    after: dotBounds(spread.proposed),
    original: entry.local,
  };
}
export function captureGuide(p: Project, id: string, scene: Scene) {
  const l = editable(p, id);
  const entry = scene.entries.find((entry) => entry.layer === l);
  let path = l.kind === 'stroke' ? entry?.rings?.[0] : undefined;
  if (!path && l.drawing) {
    const d = l.drawing;
    if (d.axis !== undefined || d.guards.length || l.punch || l.protection)
      throw Error('Välj ett penseldrag utan spegling eller skydd.');
    const pen = editDrawing(
      {
        style: l.style,
        ss: l.ss,
        color: l.color,
        extra: l.extra,
        pair: l.pair,
        erase: false,
        radius: d.radius,
      },
      l,
    );
    path = geometry(d.tool, pen.draft!.points, {
      ...d,
      ss: l.ss,
      d: holes[l.ss],
      gap: gap + l.extra,
      style: l.style,
      seed: l.seed,
      maxCount: 5000,
    }).path;
    if (d.tool === 'oval') path = [...path, path[0]];
  }
  if (!path || path.length < 2 || l.pair)
    throw Error('Välj ett penseldrag med minst två punkter utan spegling.');
  if (path.length > 512) throw Error('För lång bana. Rita ett kortare penseldrag med högst 512 punkter.');
  const guide = path.map((pt) => matrixPoint(l, pt));
  return guide;
}
