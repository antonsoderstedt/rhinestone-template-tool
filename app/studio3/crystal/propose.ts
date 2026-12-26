import { collisions } from '@/src/lib/rhinestone-engine/studio3';
import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { cleanRecipe, sizes } from '../../../studio2/atelierRecipes';
import {
  add,
  alter,
  bounds,
  centered,
  fills,
  holes,
  layerBase,
  nice,
  parseProject,
  resize,
  shape,
  shapes,
  type Point,
  type Project,
  type Layer,
} from '../project';
import { ground } from '../preview/ground';
import { assemble, outlineVinyl, renderLayer, toStoneLayer, type Entry, type Scene } from '../scene';
import { lockedFillError } from '../changeGuard';
import type { Edit } from './commands';

export class Unchanged extends Error {}
export type Context = { p: Project; id: string; scene: Scene; zone?: string; region?: Point[] };
export type Proposal = {
  p: Project;
  id: string;
  scene: Scene;
  note: string;
  change: string;
  blocked?: string;
};

// Points are sampled on the garment in mm. Either side of a linked pair addresses
// the same source index; touching both sides must never thin that index twice.
export function marked(entry: Entry, region: Point[]) {
  const box = bounds(region);
  const selected = new Set<number>();
  if (region.length < 3 || region.length > 512) return selected;
  for (const dot of entry.dots) {
    if (Math.abs(dot.x - box.x) > box.w / 2 || Math.abs(dot.y - box.y) > box.h / 2) continue;
    if (pointInPolygon(dot, region)) selected.add(dot.source);
  }
  return selected;
}
function requireRange(v: number, lo: number, hi: number, field: string) {
  if (!Number.isFinite(v) || v < lo || v > hi)
    throw Error(field + ' behöver ligga mellan ' + nice(lo, 2) + ' och ' + nice(hi, 2) + '.');
  return v;
}
export function editStones(entry: Entry, e: Edit, region?: Point[] | ReadonlySet<number>) {
  if (entry.layer.material !== 'stone' || !entry.local.length)
    throw Error('Välj ett lager med synliga stenar.');
  if (!region && e.remove) throw Error('Ringa in stenarna först. Hela lagret ligger kvar.');
  const chosen = region
    ? Array.isArray(region) ? marked(entry, region) : region
    : new Set(entry.local.map((_, i) => i));
  if (!chosen.size) throw Error('Inga stenar i markeringen på det valda lagret. Ringa in igen.');
  const remove = new Set<number>();
  if (e.isolated) {
    // Find stones with no neighbour closer than twice the average hole diameter.
    const connected = new Set(
      collisions(
        entry.local.map((d) => ({ ...d, d: d.d * 2 })),
        0.002
      )
    );
    for (const i of chosen) if (!connected.has(i)) remove.add(i);
    if (!remove.size) throw Error('Jag hittar inga ensamma stenar i urvalet.');
  }
  if (e.remove) for (const i of chosen) remove.add(i);
  if (e.keep !== undefined || e.budget !== undefined) {
    const indices = Array.from(chosen).filter((i) => !remove.has(i));
    const factor = (e.pair ?? entry.layer.pair) ? 2 : 1;
    const limit =
      e.budget === undefined
        ? Infinity
        : Math.floor(requireRange(e.budget, 1, 80000, 'Antalet stenar') / factor);
    const keep = Math.min(
      limit,
      Math.max(
        1,
        Math.round(indices.length * requireRange(e.keep ?? 1, 0.01, 1, 'Andelen som ska vara kvar'))
      )
    );
    if (keep < 1) throw Error('Ett spegelpar behöver minst två stenar.');
    if (keep >= indices.length && !remove.size)
      throw Error('Urvalet ryms redan inom den gränsen. Prova ett lägre antal.');
    if (keep < indices.length) {
      if (collisions(entry.local, 0.001).length)
        throw Error('Rätta överlappande hål innan du minskar antalet.');
      const stay = new Set(
        thinStones(
          indices.map((i) => entry.local[i]),
          keep
        )
      );
      indices.forEach((source, i) => {
        if (!stay.has(i)) remove.add(source);
      });
    }
  }
  if (remove.size === entry.local.length)
    throw Error('Det skulle ta bort alla stenar på lagret. Välj en mindre del.');
  const local = entry.local.map((d, i) =>
    chosen.has(i) ? { ...d, color: e.color ?? d.color, ...(e.ss ? { ss: e.ss, d: holes[e.ss] } : {}) } : d
  );
  const result = toStoneLayer({ ...entry, local }, remove);
  if (e.ss && !region) result.ss = e.ss;
  if (e.color && !region) result.color = e.color;
  return result;
}
function patch(l: Layer, e: Edit, axis = 0) {
  let q = { ...l };
  if (e.material) {
    if (l.kind !== 'shape' && l.kind !== 'text')
      throw Error('Välj en form eller ett textlager för att växla mellan vinyl och strass.');
    q.material = e.material;
  }
  if (
    q.kind === 'fabric' &&
    (e.moveX || e.moveY || e.width || e.scale || e.rotation || e.pair !== undefined || e.flip)
  )
    throw Error('Ett heltäckande lager följer plagget. Markera ett fritt motiv för att flytta det.');
  if (q.material === 'vinyl' && (e.ss || e.style || e.extra !== undefined || e.accent))
    throw Error('Byt till strass för att välja stenar och fyllning.');
  if (e.color) {
    if (e.accent) q.accent = e.color;
    else {
      q.color = e.color;
      if (q.dots) q.dots = q.dots.map((d) => ({ ...d, color: e.color! }));
    }
  }
  if (e.ss) {
    if (!Object.hasOwn(holes, e.ss) || (q.recipe && !Object.hasOwn(sizes, e.ss)))
      throw Error('Välj en storlek som passar lagret.');
    q.ss = e.ss;
  }
  if (e.width !== undefined || e.scale !== undefined) {
    const w = e.width ?? q.width * e.scale!;
    requireRange(w, q.recipe ? (q.recipe.pair ? 86 : 40) : 5, q.recipe ? 220 : 1200, 'Bredden i mm');
    q = resize(q, w);
  }
  if (e.rotation !== undefined) {
    requireRange(e.rotation, -360, 360, 'Vinkeln i grader');
    q.rotation = (q.rotation + e.rotation) % 360;
  }
  q.x = requireRange(q.x + (e.moveX ?? 0), -3000, 3000, 'X i mm');
  q.y = requireRange(q.y + (e.moveY ?? 0), -3000, 3000, 'Y i mm');
  if (e.flip) q.flip = !q.flip;
  if (e.pair !== undefined) {
    q.pair = e.pair;
    if (e.pair && Math.abs(q.x - axis) < q.width / 2 + 3)
      q.x = axis + (q.x > axis ? 1 : -1) * (q.width / 2 + 5);
  }
  if (e.seed) q.seed = (q.seed % 999999) + 1;
  if (e.extra !== undefined) {
    if (q.dots) throw Error('Stenarna har fasta lägen. Öka bredden för större mellanrum.');
    q.extra = requireRange(e.extra, 0, 50, 'Extra mellanrum i mm');
  }
  if (e.detail || e.decor) {
    if (!q.recipe)
      throw Error(
        'Den här ändringen kräver ett motiv från Former i Motivateljén. Du kan också ringa in stenar här.'
      );
    q.recipe = cleanRecipe({
      ...q.recipe,
      detail: e.detail ?? q.recipe.detail,
      decoration: e.decor ?? q.recipe.decoration,
    });
  }
  if (e.style) {
    if (q.recipe) {
      const fill = ({ contour: 'outline', hex: 'solid', fadeDown: 'fade' } as Record<string, string>)[
        e.style
      ];
      if (!fill)
        throw Error(
          'För det här motivet kan du välja kontur, tät fyllning eller toning. Prova ”Lägg till en cirkel med ringar”.'
        );
      q.recipe = cleanRecipe({ ...q.recipe, fill });
    } else {
      if (!Object.hasOwn(fills, e.style) || q.kind === 'stroke' || q.dots)
        throw Error(
          'Fyllning kräver en sluten form, text eller ett heltäckande lager. För prickar kan du välja ”20 % färre stenar”.'
        );
      q.style = e.style;
    }
  }
  return q;
}
function position(ctx: Context, item: Layer) {
  const { zones, face } = ground(ctx.p.garment);
  const main = zones[ctx.zone ?? ''] ?? zones.mid ?? Object.values(zones)[0];
  const base = { ...item, side: ctx.p.garment.side };
  const attempts = ctx.zone ? [main] : [main, ...Object.values(zones)];
  const height = renderLayer(base).height;
  // Prefer the requested area. Use actual scene checks for every alternative.
  const seen = new Set<string>();
  let first: Project | undefined;
  for (const [, x, y] of attempts) {
    const adjusted = base.pair && Math.abs(x - face.x) < 0.001 ? face.x - base.width / 2 - 5 : x;
    for (const offset of ctx.zone ? [0] : [0, height + 9]) {
      const key = adjusted + '-' + (y + offset);
      if (seen.has(key)) continue;
      if (seen.size >= 8 || (seen.size > 0 && ctx.p.layers.some((l) => l.kind === 'fabric' && !l.hidden)))
        return first!;
      seen.add(key);
      const candidate = add(ctx.p, [{ ...base, x: adjusted + (item.x ?? 0), y: y + offset + (item.y ?? 0) }]);
      first ??= candidate;
      if (!assemble(candidate).issueIds.has(candidate.layers.at(-1)!.id)) return candidate;
    }
  }
  return first!;
}

export async function propose(ctx: Context, e: Edit): Promise<Proposal> {
  const { p, scene, region } = ctx;
  let id = ctx.id,
    result: Project;
  let note = '';
  if (e.ss && !Object.hasOwn(holes, e.ss)) throw Error('Okänd stenstorlek.');
  if (
    region &&
    Object.keys(e).some((k) => !['color', 'ss', 'keep', 'budget', 'remove', 'isolated'].includes(k))
  )
    throw Error(
      'I en markering kan du byta färg eller storlek, glesa ut eller ta bort stenar. Avsluta markeringen för att ändra hela lagret.'
    );
  if (e.border) {
    if (p.layers.length >= 160) throw Error('Det finns redan 160 lager.');
    const outline = outlineVinyl(p, id, e.ss ?? 'SS6');
    id = outline.id;
    result = e.color ? alter(outline.project, id, { color: e.color }) : outline.project;
    note = 'Ny strasskant på ett eget lager runt vinylen. Båda kan redigeras var för sig.';
  } else if (e.shape || e.lettering !== undefined) {
    if (p.layers.length >= 160) throw Error('Det finns redan 160 lager.');
    const item = e.shape
      ? layerBase('shape', shapes[e.shape], { width: 60, rings: centered([shape(e.shape)], 60).rings })
      : await (await import('../lettering')).makeText(e.lettering!, 95);
    if (e.keep !== undefined || e.remove || e.isolated)
      throw Error('Lägg till motivet först. Sedan kan du välja vilka stenar som ska tas bort.');
    const prepared = patch(item, e);
    if (e.budget !== undefined) {
      if (prepared.material === 'vinyl') throw Error('En stenbudget gäller bara strass.');
      const copies = prepared.pair ? 2 : 1;
      prepared.limit = Math.floor(requireRange(e.budget, copies, 40000 * copies, 'Antal stenar') / copies);
    }
    result = position(ctx, prepared);
    id = result.layers.at(-1)!.id;
    note = 'Nytt lager. Befintliga motiv ligger kvar.';
  } else {
    const l = p.layers.find((a) => a.id === id && a.side === p.garment.side);
    if (!l || l.hidden) throw Error('Klicka på motivet du vill ändra på plagget.');
    if (l.locked) throw Error('Lagret är låst. Lås upp det under Lager först.');
    const entry = scene.entries.find((a) => a.layer.id === id);
    let q = l;
    if (
      region ||
      e.keep !== undefined ||
      e.budget !== undefined ||
      e.remove ||
      e.isolated ||
      (l.dots && e.ss)
    ) {
      if (!entry) throw Error('Rätta lagrets placering först.');
      q = editStones(entry, e, region);
      note = l.dots
        ? 'Fasta stenlägen.'
        : 'Lagret blir enskilda stenar. Du kan ångra för att få tillbaka originalet.';
      if (e.pair ?? l.pair) note += ' Ändringen gäller båda i paret.';
    }
    if (!region) q = patch(q, e, scene.face.x);
    if (JSON.stringify(q) === JSON.stringify(l))
      throw new Unchanged('Lagret har redan de värdena. Prova en annan ändring.');
    result = alter(p, id, q);
  }
  parseProject(JSON.stringify(result));
  const after = assemble(result);
  const entry = after.entries.find((a) => a.layer.id === id);
  const before = scene.entries.find((a) => a.layer.id === id);
  const n = entry?.dots.length ?? 0;
  const count =
    entry?.layer.material === 'vinyl'
      ? 'Vinyl'
      : nice(before?.dots.length ?? 0, 0) + ' → ' + nice(n, 0) + ' stenar';
  const size = entry ? nice(entry.width) + ' × ' + nice(entry.height) + ' mm' : '';
  let blocked = lockedFillError(p, result, scene, after) ?? after.errors[0];
  if (region && entry && !blocked && !e.remove && !e.keep && !e.budget && !e.isolated && before) {
    if (before.local.length !== entry.local.length)
      blocked = 'Antalet stenar skulle ändras. Välj en annan storlek.';
  }
  return { p: result, id, scene: after, change: [count, size].filter(Boolean).join(' · '), note, blocked };
}

export function versions(l: Layer) {
  if (l.material === 'vinyl')
    return ['Gör 10 % mindre', 'Spegelvänd', 'Rotera 10 grader', 'Gör den guld', 'Byt till strass'];
  if (l.dots || l.kind === 'stroke')
    return ['Gör den guld', '10 % färre stenar', '20 % färre stenar', 'Spegelvänd', 'Gör 15 % större'];
  if (l.recipe) return ['Bara kontur', 'Tät fyllning', 'Tona nedåt', 'Ny variant', 'Gör dekoren guld'];
  return ['Fyll med ringar', 'Fyll i spiral', 'Följ formen', 'Fyll luckor', 'Tät fyllning'];
}
