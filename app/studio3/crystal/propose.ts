import { paint } from '../alphabets/paint';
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
  isArabic,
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
    ? Array.isArray(region)
      ? marked(entry, region)
      : region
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
function patch(l: Layer, e: Edit, axis?: number) {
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
      Object.assign(q,paint(l,e.color));
      if (q.letterDesign) q.letterDesign = { ...q.letterDesign, color: e.color };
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
    if (e.pair && axis !== undefined && Math.abs(q.x - axis) < q.width / 2 + 3)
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

function pocketZone(ctx: Context, { pockets, pocketAnchor }: Edit) {
  if (!pockets) return ctx.zone;
  const { zones } = ground(ctx.p.garment);
  if (pockets !== 'current' && pockets !== ctx.p.garment.side)
    throw Error('Välj ' + (pockets === 'front' ? 'framsidan' : 'baksidan') + ' av plagget först.');
  if (!zones.pL || !zones.pR) throw Error('Välj ett plagg med två fickor på den här sidan.');
  return pocketAnchor ?? (ctx.zone === 'pR' ? 'pR' : 'pL');
}

// Validate the full hole disc against a pocket. The garment check alone
// cannot catch spills onto the surrounding fabric.
function pocketDetails(ctx: Context, entry: Entry, { pockets, pocketAnchor }: Edit) {
  const { zones } = ground(ctx.p.garment);
  const { pL, pR } = zones;
  if (!pL || !pR || (!entry.layer.pair && !pocketAnchor)) return;
  const targets = pocketAnchor ? [zones[pocketAnchor]] : [pL, pR];
  const onPocket = targets.some(
    ([, x, y, w, h]) => Math.abs(entry.layer.x - x) <= w / 2 && Math.abs(entry.layer.y - y) <= h / 2
  );
  if (!pockets && !onPocket) return;
  const outside = entry.dots.filter(
    (d) =>
      !targets.some(
        ([, x, y, w, h]) =>
          Math.abs(d.x - x) + d.d / 2 <= w / 2 + 1e-6 && Math.abs(d.y - y) + d.d / 2 <= h / 2 + 1e-6
      )
  );
  return {
    label: pocketAnchor
      ? zones[pocketAnchor][0]
      : ctx.p.garment.side === 'back'
        ? 'båda bakfickorna'
        : 'båda framfickorna',
    warning: outside.length
      ? nice(outside.length, 0) +
        (pocketAnchor
          ? ' hål når utanför den uppskattade fickan.'
          : ' hål når utanför de uppskattade fickorna.') +
        ' Minska bredden eller flytta motivet.'
      : undefined,
  };
}

async function ordinaryText(e: Edit, current?: Layer) {
  const { defaultTextSpacing, makeText } = await import('../lettering');
  const word = e.lettering ?? e.replacement ?? current?.text;
  if (!word) throw Error('Markera texten du vill ändra på plagget.');
  const curve = requireRange(e.bend ?? current?.curve ?? 0, -60, 60, 'Böjningen i grader');
  const previous = isArabic(word) ? undefined : current?.tracking;
  const tracking = e.letterSpacing ?? (e.letterShift !== undefined
    ? (previous ?? defaultTextSpacing(current?.font ?? 'archivo-black')) + e.letterShift
    : previous);
  const next = await makeText(
    word, current?.width ?? 95, current?.font, curve, current?.ss, current?.textPath, tracking
  );
  if (!current) return next;
  const { text, name, font, rings } = next;
  return { ...current, text, name, font, rings, curve, tracking };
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
  const chosen = p.layers.find((l) => l.id === id && l.side === p.garment.side && !l.hidden);
  if (e.variant) {
    // For a shape or ordinary type these two commands still change the
    // stone fill. Only Sport's editable alphabet has named variants.
    const { variant, ...rest } = e;
    if (chosen?.letterDesign && (await import('../alphabets/families')).sportExtra(chosen.letterDesign) !== undefined)
      e = { ...rest, alphabet: variant };
    else if (variant === 'sport-outline' || variant === 'sport-filled')
      e = { ...rest, style: variant === 'sport-outline' ? 'contour' : 'hex' };
    else throw Error('Markera en text i Simple Sport Narrow för att byta variant.');
  }
  const zone = pocketZone(ctx, e);
  const editText = e.bend !== undefined || e.replacement !== undefined ||
    e.letterSpacing !== undefined || e.letterShift !== undefined;
  if (editText && (e.shape || e.keep !== undefined || e.remove || e.isolated || e.border))
    throw Error('Ändra texten först. Gör övriga ändringar i nästa steg.');
  if (e.letterMove) {
    if (Object.keys(e).length > 1) throw Error('Flytta en bokstav i taget. Gör andra ändringar i nästa steg.');
    const { index, delta } = e.letterMove;
    result = await (await import('../letterAdjust')).moveLetter(p, id, index, delta);
    note = 'Bokstav ' + (index + 1) + ' · ' + nice(Math.abs(delta), 2) + ' mm åt ' + (delta < 0 ? 'vänster' : 'höger') + ' i ordet.';
  } else if (
    e.alphabet ||
    (editText && !e.lettering && chosen?.kind !== 'text') ||
    (chosen?.letterDesign &&
      !region &&
      !e.shape &&
      !e.lettering &&
      (e.ss || e.width !== undefined || e.scale !== undefined || e.budget !== undefined))
  ) {
    const word = await (await import('./word')).proposeWord({ ...ctx, zone }, e);
    id = word.id;
    const placed = word.project.layers.find((l) => l.id === id)!;
    const anchor = !e.lettering && e.pockets && zone ? ground(p.garment).zones[zone] : undefined;
    const adjusted = patch(
      anchor ? { ...placed, x: anchor[1], y: anchor[2] } : placed,
      { moveX: e.moveX, moveY: e.moveY, rotation: e.rotation, flip: e.flip, pair: e.pair },
      scene.face.x
    );
    result = alter(word.project, id, adjusted);
    note = word.note;
  } else if (e.border) {
    if (p.layers.length >= 160) throw Error('Det finns redan 160 lager.');
    const outline = outlineVinyl(p, id, e.ss ?? 'SS6');
    id = outline.id;
    result = e.color ? alter(outline.project, id, { color: e.color }) : outline.project;
    note = 'Ny strasskant på ett eget lager runt vinylen. Båda kan redigeras var för sig.';
  } else if (e.shape || e.lettering !== undefined) {
    if (p.layers.length >= 160) throw Error('Det finns redan 160 lager.');
    const item = e.shape
      ? layerBase('shape', shapes[e.shape], { width: 60, rings: centered([shape(e.shape)], 60).rings })
      : await ordinaryText(e);
    if (e.keep !== undefined || e.remove || e.isolated)
      throw Error('Lägg till motivet först. Sedan kan du välja vilka stenar som ska tas bort.');
    const prepared = patch(item, e);
    if (e.budget !== undefined) {
      if (prepared.material === 'vinyl') throw Error('En stenbudget gäller bara strass.');
      const copies = prepared.pair ? 2 : 1;
      prepared.limit = Math.floor(requireRange(e.budget, copies, 40000 * copies, 'Antal stenar') / copies);
    }
    // patch() receives no axis for a new motif. Its x,y still represent only
    // the requested offset. position() sets the actual pair anchor once.
    result = position({ ...ctx, zone }, prepared);
    id = result.layers.at(-1)!.id;
    note = 'Nytt lager. Befintliga motiv ligger kvar.';
  } else {
    const l = p.layers.find((a) => a.id === id && a.side === p.garment.side);
    if (!l || l.hidden) throw Error('Klicka på motivet du vill ändra på plagget.');
    if (l.locked) throw Error('Lagret är låst. Lås upp det under Lager först.');
    const entry = scene.entries.find((a) => a.layer.id === id);
    if (editText && e.budget !== undefined) throw Error('Ändra texten först. Ange stenbudgeten i nästa steg.');
    let q = editText ? await ordinaryText(e, l) : l;
    if (
      region ||
      e.keep !== undefined ||
      e.budget !== undefined ||
      e.remove ||
      e.isolated ||
      (l.dots && e.ss)
    ) {
      if (!entry) throw Error('Rätta lagrets placering först.');
      if (l.letterDesign?.seam)
        throw Error('Texten följer en söm. Redigera hela texten eller dela upp ordet i Text → Strasstypsnitt innan du ändrar enskilda stenar.');
      q = editStones(entry, e, region);
      note = l.dots
        ? 'Fasta stenlägen.'
        : 'Lagret blir enskilda stenar. Du kan ångra för att få tillbaka originalet.';
      if (e.pair ?? l.pair) note += ' Ändringen gäller båda i paret.';
    }
    if (e.pockets) {
      const [, x, y] = ground(p.garment).zones[zone!];
      q = { ...q, x, y };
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
  const pocket = entry && pocketDetails(ctx, entry, e);
  const side = p.garment.side === 'back' ? 'Bak' : 'Fram';
  if (entry) {
    const l = entry.layer;
    const zoneName = pocket?.label ?? (zone && ground(p.garment).zones[zone]?.[0]) ?? '';
    const details = [
      l.pair ? '2 motiv' : '1 motiv',
      side,
      zoneName || 'fri placering',
      size,
      l.material === 'stone' ? l.ss : '',
      e.color,
      l.kind === 'text' && e.bend !== undefined ? 'böjning ' + nice(e.bend) + '°' : '',
      l.kind === 'text' && (e.letterSpacing !== undefined || e.letterShift !== undefined)
        ? 'teckenavstånd ' + nice(l.tracking!) + ' före anpassning till textens bredd'
        : '',
      e.style ? fills[e.style as keyof typeof fills] : '',
      e.moveX ? nice(Math.abs(e.moveX)) + ' mm ' + (e.moveX < 0 ? 'vänster' : 'höger') : '',
      e.moveY ? nice(Math.abs(e.moveY)) + ' mm ' + (e.moveY < 0 ? 'upp' : 'ner') : '',
      e.rotation ? nice(e.rotation) + '°' : '',
    ];
    note = [details.filter(Boolean).join(' · '), note].filter(Boolean).join('. ');
    if (pocket?.warning) {
      if (e.pockets) blocked ??= pocket.warning;
      else note += ' ' + pocket.warning;
    }
  }
  if (e.color && Object.keys(e).every((key) => key === 'color' || key === 'accent')) {
    // Include other layers, especially automatic fills that react to obstacles.
    if (
      after.dots.length !== scene.dots.length ||
      scene.dots.some((d, i) => {
        const q = after.dots[i];
        return (
          d.owner !== q.owner ||
          Math.abs(d.x - q.x) > 1e-8 ||
          Math.abs(d.y - q.y) > 1e-8 ||
          d.d !== q.d ||
          d.ss !== q.ss
        );
      })
    )
      blocked = 'Färgen skulle påverka stenarnas lägen. Välj färg för hela det markerade lagret.';
  }
  return { p: result, id, scene: after, change: count, note, blocked };
}

export function versions(l: Layer) {
  if (l.material === 'vinyl')
    return ['Gör 10 % mindre', 'Spegelvänd', 'Rotera 10 grader', 'Gör den guld', 'Byt till strass'];
  if (l.letterDesign)
    return ['Gör den guld', 'Gör den rosa', 'Gör 8 % större', 'Gör 15 % större', 'Rotera 5 grader'];
  if (l.dots || l.kind === 'stroke')
    return ['Gör den guld', '10 % färre stenar', '20 % färre stenar', 'Spegelvänd', 'Gör 15 % större'];
  if (l.recipe) return ['Bara kontur', 'Tät fyllning', 'Tona nedåt', 'Ny variant', 'Gör dekoren guld'];
  return ['Fyll med ringar', 'Fyll i spiral', 'Följ formen', 'Fyll luckor', 'Tät fyllning'];
}
