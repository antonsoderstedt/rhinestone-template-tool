import { combineOutlines } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import type { Paint, Part } from '@/src/lib/rhinestone-engine/studio3/composition';
import { paint } from '@/src/lib/rhinestone-engine/studio3/paint';
import { placements } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { segmentDistance } from '@/src/lib/rhinestone-engine/studio3/quality';
import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import { contains } from '../../../studio2/wardrobe';
import { checkedPlacement } from '../changeGuard';
import { blank, mirrorShape } from '../crystal/free/fitParts';
import { protectedAreas, protects } from '../preview/mask';
import { alter, bounds, gap, holes, matrixPoint, type Layer, type Project, type Stone } from '../project';
import { assemble, dotBounds, vinylClearance } from '../scene';
import { offsetPattern, validPattern, type Pattern } from './spec';

// Respect resizing in the canvas, where only centre distances scale. The
// diameters of the holes always come from the active physical presets.
export function readPattern(l: Layer): Pattern {
  if (!l.pattern) throw Error('Lagret har inga sparade mönsterinställningar.');
  const b = l.dots ? dotBounds(l.dots) : bounds(l.rings!.flat());
  const d = l.dots?.reduce((n, p) => Math.max(n, p.d), 0) ?? 0;
  const scale = b.w > d ? Math.max(0.001, (l.width - d) / (b.w - d)) : 1;
  const r = offsetPattern(l.pattern, { x: 0, y: 0 }, scale);
  return l.dots && l.limit < l.dots.length ? { ...r, budget: Math.min(r.budget, l.limit) } : r;
}

function prepare(spec: Pattern, color: string) {
  const { frame, mirror, seed, extra, fade, budget, layout } = spec;
  const sizes = spec.sizes.map((ss) => ({ ss, d: holes[ss] })).sort((a, b) => a.d - b.d);
  const draw = (part: Part) => {
    const request: Paint = {
      frame,
      part,
      sizes,
      gap: gap + extra,
      seed,
      fade,
      color,
      layout,
      limit: Math.max(1600, Math.min(16000, budget * 2)),
    };
    const input = paint(request);
    return mirror ? mirrorShape(input, frame.x) : input;
  };
  const shape = draw(spec.part);
  const openings = spec.mask.map((part) => draw(part).rings);
  const voids = openings.map((rings) => blank(rings, 0));
  const polygon = spec.boundary && {
    ...bounds(spec.boundary),
    rings: [spec.boundary.map((p) => [p.x, p.y] as [number, number])],
  };
  function inside(d: Stone) {
    if (voids.some((hit) => hit(d))) return false;
    if (polygon && !contains(polygon, d.x, d.y, d.d / 2)) return false;
    if (frame.guide)
      return frame.guide.some((b, i, g) => i > 0 && segmentDistance(d, g[i - 1], b) + d.d / 2 <= frame.w / 2);
    return (
      Math.abs(d.x - frame.x) + d.d / 2 <= frame.w / 2 + 1e-8 &&
      Math.abs(d.y - frame.y) + d.d / 2 <= frame.h / 2 + 1e-8
    );
  }
  return { shape, sizes, openings, inside };
}

// Recompute one accepted part only. Every surviving centre is checked in local
// coordinates against the original drawing area, then again in world mm for
// both copies. Neighbouring layers and the history remain immutable.
export function editPattern(p: Project, id: string, r: Pattern) {
  const l = p.layers.find((layer) => layer.id === id && layer.side === p.garment.side);
  if (!l?.pattern || l.locked || l.hidden) throw Error('Välj ett synligt, olåst mönster på den här sidan.');
  if (!validPattern(r, holes)) throw Error('Kontrollera mönstrets storlek och kontrollpunkter.');
  const { shape, sizes, openings, inside } = prepare(r, l.color);
  const rest = assemble({
    ...p,
    layers: p.layers.filter((item) => item !== l && (item.kind !== 'fabric' || item.locked)),
  });
  let layer: Layer;
  let skipped = 0;
  if (l.kind === 'shape') {
    const raw = openings.length ? combineOutlines('subtract', [shape.rings, ...openings]) : shape.rings;
    const b = bounds(raw.flat());
    if (!raw.length || raw.some((ring) => ring.length < 3) || b.w < 4 || b.h < 4)
      throw Error('Välj en större, sluten form.');
    const rings = raw.map((ring) => ring.map(({ x, y }) => ({ x: x - b.x, y: y - b.y })));
    layer = { ...l, ...matrixPoint(l, b), width: b.w, rings, pattern: offsetPattern(r, b) };
  } else {
    const index = placements({
      ...sizes[0],
      secondary: sizes.at(-1),
      gap,
      style: 'hex',
      obstacles: rest.dots,
      maxCount: 32000,
    });
    const guard = l.protection && protectedAreas(p.garment, l.protection);
    const vinyl = rest.vinyl.map((v) => vinylClearance(v, gap));
    const safe = (d: Stone) =>
      contains(rest.face, d.x, d.y, d.d / 2) &&
      index.available(d) &&
      (!guard || !protects(guard, d)) &&
      !vinyl.some((hit) => hit(d));
    const surviving = shape.dots.filter((d) => {
      if (!inside(d)) return false;
      const a = { ...d, ...matrixPoint(l, d) };
      if (!safe(a)) return false;
      if (l.pair) {
        const b = { ...d, ...matrixPoint(l, d, true, rest.face.x) };
        if (Math.abs(a.x - b.x) < d.d + gap || !safe(b)) return false;
        index.place(b, b);
      }
      index.place(a, a);
      return true;
    });
    skipped = shape.dots.length - surviving.length;
    const keep =
      surviving.length > r.budget ? thinStones(surviving, r.budget).map((i) => surviving[i]) : surviving;
    if (!keep.length) throw Error('Inga stenar ryms här. Minska mönstret eller välj en mindre sten.');
    const b = dotBounds(keep);
    layer = {
      ...l,
      ...matrixPoint(l, b),
      ss: keep[0].ss,
      width: b.w,
      limit: keep.length,
      dots: keep.map((d) => ({ ...d, x: d.x - b.x, y: d.y - b.y })),
      pattern: offsetPattern(r, b),
    };
  }
  const next = alter(p, id, layer);
  const scene = assemble(next);
  checkedPlacement(p, next, scene);
  if (scene.errors.length) throw Error(scene.errors[0]);
  return {
    p: next,
    id,
    layer,
    scene,
    count: scene.entries.find((e) => e.layer.id === id)?.dots.length ?? 0,
    skipped,
  };
}
