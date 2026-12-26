import { offsetPattern, type Pattern } from '../../pattern/spec';
import { combineOutlines } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import { paint } from '@/src/lib/rhinestone-engine/studio3/paint';
import type { Part, Paint } from '@/src/lib/rhinestone-engine/studio3/composition';
import { placementStats, segmentDistance } from '@/src/lib/rhinestone-engine/studio3/quality';
import { placements } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import { lockedFillError } from '../../changeGuard';
import {
  add,
  checkEditableProject,
  gap,
  holes,
  nice,
  type Layer,
  type Project,
  type Stone,
} from '../../project';
import { assemble, vinylClearance } from '../../scene';
import type { Context, Proposal } from '../propose';
import { resolveAreas } from './areas';
import { markNames, type Plan } from './brief';
import { validateDrawing } from './composeClient';
import { blank, broad, fitPart, makeFoil, mirrorShape, picturePart, placePart, stoneLayer } from './fitParts';

type Stats = {
  adjusted: number;
  skipped: number;
  thinned: number;
  missing: string[];
  minimumGap: number | null;
  total: number;
  zones: string[];
};
export type Result = Proposal & { added: Layer[]; count: number; stats: Stats; positions?: Plan['keep'] };
type Side = Layer['side'];
const turn = (p: Project, side: Side): Project =>
  side === p.garment.side ? p : { ...p, garment: { ...p.garment, side } };
// Switching the view must not regenerate the pattern or redistribute a shared budget.
export function resultOnSide(result: Result, side?: Side): Result {
  if (!side || side === result.p.garment.side) return result;
  const layer = result.added.find((l) => l.side === side && !l.hidden);
  if (!layer) return result;
  const p = turn(result.p, side);
  return { ...result, p, id: layer.id, scene: assemble(p) };
}
const sides: Side[] = ['front', 'back'];
const split = (limit: number, n: number, i: number) =>
  Math.floor((limit * (i + 1)) / n) - Math.floor((limit * i) / n);

export function guardFor(s: Plan['settings'], zone?: string) {
  const pocket = s.target === 'pocket' || (s.target === 'zone' && /^p[LR]$|^pouch|^cargo/.test(zone ?? ''));
  return s.protect ? { mm: 4, pockets: !pocket, seams: true } : undefined;
}

// Keep all original layers on both sides as obstacles. Every option starts from
// this same immutable project so previews never compound each other's stones.
export function createDesign(ctx: Context, plan: Plan): Result {
  const { settings: s, seed, art } = plan,
    { palette, parts, title } = validateDrawing(plan.drawing);
  if (
    !Number.isInteger(s.budget) ||
    s.budget < 1 ||
    s.budget > 12000 ||
    !s.sizes.length ||
    s.sizes.some((x) => !Object.hasOwn(holes, x))
  )
    throw Error('Välj stenstorlek och ett heltal mellan 1 och 12 000 stenar.');
  if (s.width !== undefined && (!Number.isFinite(s.width) || s.width < 12 || s.width > 1200))
    throw Error('Välj en bredd mellan 12 och 1 200 mm.');
  if (!Number.isFinite(s.density) || s.density < 0.3 || s.density > 2) throw Error('Kontrollera tätheten.');
  if (art && (s.material !== 'stone' || s.sizes.length !== 1))
    throw Error('För en illustration, välj strass och en stenstorlek.');
  const active = ctx.p.garment.side;
  const selected: Side[] =
    s.side === 'both'
      ? [active, active === 'back' ? 'front' : 'back']
      : [s.side === 'current' ? active : s.side];
  const traceTarget = s.target === 'lasso' || s.target === 'sketch';
  if (traceTarget && (selected.length !== 1 || selected[0] !== active))
    throw Error('Markeringen gäller bara sidan du ritade på. Välj aktuell sida.');
  const hide = s.target === 'sketch' && !plan.trace;
  const base = hide
    ? { ...ctx.p, layers: ctx.p.layers.map((l) => (l.id === ctx.id ? { ...l, hidden: true } : l)) }
    : ctx.p;
  const old = sides.map((side) => (side === active && !hide ? ctx.scene : assemble(turn(base, side))));
  const existing = old.reduce((a, b) => a + b.dots.length, 0);
  const available = s.budget - (s.total ? existing : 0);
  const sizes = s.sizes.map((ss) => ({ ss, d: holes[ss] })).sort((a, b) => a.d - b.d);
  const stats: Stats = {
    adjusted: 0,
    skipped: 0,
    thinned: 0,
    missing: [],
    minimumGap: null,
    total: 0,
    zones: [],
  };
  const layers: Layer[] = [];
  const positions: NonNullable<Plan['keep']> = [];
  const zone = plan.zone ?? ctx.zone;
  const items = parts.map((part, i) => ({ part, i })).filter((x) => x.part.kind !== 'void');
  // A retained asymmetric design need not have half its stones on each leg.
  // Reserve matching parts globally, sharing only spare stones between areas
  // that have new work. Match duplicate parts once each.
  const saved = plan.keep?.slice() ?? [];
  let reserved = 0;
  let pendingAreas = 0;
  const panels = selected.map((side) => {
    const scene = old[sides.indexOf(side)],
      p = turn(ctx.p, side);

    const areas = resolveAreas(
      { ...ctx, p, scene: hide ? ctx.scene : scene, zone },
      {
        target: s.target,
        hand: s.hand,
        trace: plan.trace,
        guard: guardFor(s, zone),
      }
    );
    const groups = areas.map((area) => {
      let fixed = 0;
      const ordered = items
        .map(({ part, i }) => {
          const key = JSON.stringify([side, area.key, { ...part, ink: 0 }]);
          const found = saved.findIndex((v) => v.key === key);
          const prior = found < 0 ? undefined : saved.splice(found, 1)[0];
          fixed += prior?.dots.length ?? 0;
          return { part, i, key, prior };
        })
        .sort(
          (a, b) => Number(!!b.prior) - Number(!!a.prior) || Number(broad(a.part)) - Number(broad(b.part))
        );
      reserved += fixed;
      const pending = ordered.some((v) => !v.prior) ? pendingAreas++ : -1;
      return { area, ordered, fixed, pending };
    });
    return { scene, side, groups };
  });
  if (reserved && reserved > available)
    throw Error('Höj antalet stenar för att behålla alla delar på plats.');
  for (const [si, { side, scene, groups }] of panels.entries()) {
    const index = placements({
      ...sizes[0],
      secondary: sizes.at(-1),
      gap,
      style: 'hex',
      obstacles: scene.dots,
      maxCount: 12000,
    });
    const vinyl = scene.vinyl.map((v) => vinylClearance(v, gap));
    const sideLimit = split(available, selected.length, si);
    for (const [ai, { area, ordered, fixed, pending }] of groups.entries()) {
      stats.zones.push((side === 'back' ? 'Bak' : 'Fram') + ' · ' + area.label);
      let remaining = reserved
        ? fixed + (pending < 0 ? 0 : split(available - reserved, pendingAreas, pending))
        : split(sideLimit, groups.length, ai);
      if (s.material !== 'vinyl' && remaining < 1)
        throw Error('Det finns redan ' + existing + ' stenar. Höj gränsen eller räkna bara de nya stenarna.');
      if (s.width && s.width > area.w + 0.01)
        throw Error(
          area.label +
            ' rymmer högst ' +
            nice(area.w) +
            ' mm i bredd. Minska bredden eller välj en större yta.'
        );
      const limitWidth = s.width ?? area.w;
      const fitsWidth = (p: { x: number; y: number; d: number }) =>
        !s.width ||
        (area.guide
          ? area.guide.some(
              (b, i, line) => i > 0 && segmentDistance(p, line[i - 1], b) + p.d / 2 <= limitWidth / 2
            )
          : Math.abs(p.x - area.x) + p.d / 2 <= limitWidth / 2);
      const frame = {
        ...area,
        w: limitWidth,
        accepts: (p: { x: number; y: number; d: number }) => fitsWidth(p) && area.accepts(p),
      };
      const mirrored = area.hand === 'right' && groups.length > 1 && !area.guide;
      const asym = area.hand === 'right' && s.asym;
      const colorFor = (part: Part) =>
        (area.hand === 'both' ? undefined : plan.accents?.[area.hand]?.[part.kind]) ??
        palette[part.ink % palette.length];
      function settings(part: Part, i: number): Paint {
        const fitted = fitPart(part, frame, asym, !!s.width && parts.length === 1);
        if (plan.manual) {
          // Keep manual anchors and angles, including near the edge. The
          // regular garment/obstacle mask still checks every candidate.
          Object.assign(fitted, { x: part.x, y: part.y, tilt: part.tilt });
          if (plan.manual === 'spots' && part.kind === 'loop')
            fitted.h = Math.max(1, Math.min(part.h, (1.3 * part.w * frame.w) / frame.h));
        }
        return {
          part: fitted,
          frame,
          sizes,
          seed:
            (seed +
              parts.slice(0, i).filter((o) => o.kind === part.kind).length * 8191 +
              (asym ? 9011 : 0)) >>>
            0,
          gap: gap + (plan.extraGap ?? Math.max(0, 1.8 / s.density - 1)),
          layout: plan.layout,
          color: colorFor(part),
          limit: Math.min(16000, Math.max(1600, remaining * 2)),
          fade: broad(part) || plan.manual ? s.fade : 'none',
        };
      }
      function draw(input: Paint) {
        const raw = paint(input);
        return mirrored && !asym ? mirrorShape(raw, frame.x) : raw;
      }
      const openings = parts.filter((part) => part.kind === 'void').map((part) => settings(part, 0));
      const holesInPattern = openings.map((input) => draw(input).rings);
      function patternFor(input: Paint, origin: Layer, budget: number): Pattern {
        const { x, y, w, h, guide } = frame;
        return offsetPattern(
          {
            frame: { x, y, w, h, guide },
            part: input.part,
            seed: input.seed,
            sizes: sizes.map((v) => v.ss),
            extra: input.gap - gap,
            layout: input.layout,
            budget,
            fade: input.fade,
            mirror: mirrored && !asym,
            mask: openings.map((v) => v.part),
            boundary: s.target === 'lasso' ? (plan.trace ?? ctx.region) : undefined,
          },
          origin
        );
      }
      const mask = holesInPattern.map((rings) => blank(rings, 0));
      const blocks = [...vinyl, ...mask];
      const safe = (dot: Stone) =>
        frame.accepts(dot) && index.available(dot) && !blocks.some((hit) => hit(dot));
      const suffix = ' · ' + area.label;
      const start = layers.length;
      if (s.material !== 'stone') {
        const foil =
          s.material === 'hybrid'
            ? [items.find((x) => !broad(x.part) && x.part.kind !== 'spiral') ?? items[0]]
            : items;
        for (const { part, i } of foil) {
          const input = settings(part, i);
          if (s.material === 'hybrid') {
            input.part = { ...input.part, w: input.part.w * 0.65, h: input.part.h * 0.65 };
          }
          const contour = draw(input).rings;
          const rings = holesInPattern.length
            ? combineOutlines('subtract', [contour, ...holesInPattern])
            : contour;
          const l = makeFoil(
            rings,
            frame,
            side,
            'HTV · ' + markNames[part.kind] + suffix,
            s.foil,
            scene.dots,
            vinyl
          );
          layers.push({ ...l, pattern: patternFor(input, l, Math.max(1, s.budget)) });
          const hit = blank(rings, gap);
          blocks.push(hit);
          vinyl.push(hit);
        }
        if (s.material === 'vinyl') continue;
      }
      // Focal motifs have priority over background scatter and solid fills.
      // Lock the actual retained coordinates before fitting a replacement into
      // the remaining space. A palette edit changes only the ink.
      for (const [j, { part, i, key, prior }] of ordered.entries()) {
        const name = (art ? 'Illustration' : markNames[part.kind]) + suffix;
        let dots: Stone[];
        let fitted: Paint | undefined;
        if (prior) {
          dots = prior.dots.map((d) => ({ ...d, color: colorFor(part) }));
          if (remaining < dots.length || !dots.every(safe))
            throw Error('Kan inte behålla alla stenar på plats. Ändra ytan eller välj Ny skiss.');
        } else if (art) {
          dots = picturePart(art, frame, sizes[0].ss, colorFor(part), remaining, plan.process, plan.tone);
          if (mirrored && !asym) dots = mirrorShape({ dots, rings: [] }, frame.x).dots;
          const all = dots.length;
          dots = dots.filter(safe);
          stats.skipped += all - dots.length;
          if (dots.length < all * 0.88)
            throw Error('För mycket av bilden hamnar utanför den fria ytan. Prova mindre bredd.');
        } else {
          const input = settings(part, i);
          // Curves in one illustration share an anchor. Moving one eye or
          // outline independently to clear a seam would change the subject.
          const coherent = parts.length > 1 && parts.every((part) => part.points);
          const fit = placePart(input, mirrored && !asym, safe, !!s.width, !!plan.manual || coherent);
          fitted = { ...input, part: fit.part };
          stats.adjusted += Number(fit.adjusted);
          stats.skipped += fit.skipped;
          dots = fit.shape.dots;
        }
        const cap = art || prior ? remaining : Math.ceil(remaining / (ordered.length - j));
        if (dots.length > cap) {
          stats.thinned += dots.length - cap;
          dots = cap ? thinStones(dots, cap).map((k) => dots[k]) : [];
        }
        const kept = dots.filter((d) => {
          const n = index.dots.length;
          index.place(d, d);
          return index.dots.length > n;
        });
        if (kept.length) {
          const layer = stoneLayer(kept, side, name);
          const pattern = fitted ? patternFor(fitted, layer, cap) : prior?.pattern;
          positions.push({ key, dots: kept, right: area.hand === 'right', pattern });
          remaining -= kept.length;
          layers.push({ ...layer, pattern, protection: guardFor(s, zone) });
        } else stats.missing.push(name);
        if (art) break;
      }
      if (!layers.slice(start).some((l) => l.dots?.length))
        throw Error(
          'Inga nya stenar ryms på ' +
            area.label.toLowerCase() +
            '. Välj större yta eller färre begränsningar.'
        );
    }
  }
  for (const hand of ['left', 'right'] as const) {
    if (
      plan.accents?.[hand] &&
      Object.keys(plan.accents[hand]).length &&
      !panels.some(({ groups }) => groups.some(({ area }) => area.hand === hand))
    )
      throw Error('Välj en yta med vänster och höger del för att färga en sida i taget.');
  }
  const p = add(turn(base, selected[0]), layers);
  if (p.layers.length > 160) throw Error('För många lager. Förenkla mönstret eller dela upp projektet.');
  checkEditableProject(p);
  const added = p.layers.slice(base.layers.length);
  const count = added.reduce((n, l) => n + (l.dots?.length ?? 0), 0);
  const scene = assemble(p);
  const errors: string[] = [];
  for (const side of sides) {
    const view =
      side === selected[0]
        ? scene
        : selected.includes(side)
          ? assemble(turn(p, side))
          : old[sides.indexOf(side)];
    stats.total += view.dots.length;
    errors.push(...view.errors);
    const minimum = placementStats(view.dots).minimumGap;
    if (minimum !== null) stats.minimumGap = Math.min(stats.minimumGap ?? Infinity, minimum);
  }
  const blocked =
    lockedFillError(ctx.p, p, ctx.scene, scene) ??
    errors[0] ??
    (s.total && stats.total > s.budget ? 'Stenarna på båda sidor överskrider gränsen.' : undefined);
  const id = added.find((l) => l.side === p.garment.side)?.id ?? ctx.id;
  return {
    p,
    positions,
    scene,
    id,
    count,
    added,
    stats,
    blocked,
    change: title,
    note: count + ' nya stenar · ' + added.length + ' lager' + (hide ? ' · Penseldraget döljs.' : ''),
  };
}
