import { combineOutlines } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import { collisions, segmentDistance } from '@/src/lib/rhinestone-engine/studio3';
import { placements, reserve } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import {
  add,
  arabicFont,
  bounds,
  centered,
  checkEditableProject,
  gap,
  layerBase,
  matrixPoint,
  profile,
  type Layer,
  type Point,
  type Stone,
  type Project,
} from '../project';
import { assemble, dotBounds, type Entry } from '../scene';
import { lockedFillError } from '../changeGuard';
import type {Punch} from '../parts/data';

export const combineLabels = {
  unite: 'Förena',
  subtract: 'Subtrahera',
  intersect: 'Korsa',
  exclude: 'Exkludera',
  slice: 'Skär i delar på rad · 5 mm isär',
  flatten: 'Platta till',
  mask: 'Behåll stenar i masken',
  punch: 'Stansa ut med övre lagret',
};
export type CombineMode = keyof typeof combineLabels;

function flatten(entries: Entry[]): Layer {
  const dots = entries.flatMap((e) => e.dots);
  if (entries.some((e) => e.layer.material !== 'stone' || !e.dots.length) || dots.length > 40000)
    throw Error('Välj strasslager med sammanlagt högst 40 000 stenar.');
  if (collisions(dots, gap).length)
    throw Error('Stenarna ligger för tätt. Flytta isär lagren eller förena konturerna.');
  const { x, y, w } = dotBounds(dots);
  const first = entries[0].layer;
  return layerBase('dots', 'Sammanlagda stenar', {
    x,
    y,
    width: w,
    ss: first.ss,
    color: first.color,
    side: first.side,
    limit: dots.length,
    dots: dots.map((p) => ({ x: p.x - x, y: p.y - y, d: p.d, ss: p.ss, color: p.color })),
  });
}

function contours(entries: Entry[], axis: number) {
  const first = entries[0].layer;
  return entries.map(({ layer, rings }) => {
    if (
      !['shape', 'text'].includes(layer.kind) ||
      layer.dots ||
      !rings.length ||
      layer.material !== first.material
    )
      throw Error('Välj former eller text med slutna konturer av samma material.');
    const transform = (mirror: boolean) =>
      rings.map((r) => r.map((p) => matrixPoint(layer, p, mirror, axis)));
    return layer.pair ? combineOutlines('unite', [transform(false), transform(true)]) : transform(false);
  });
}

function shapeLayer(first: Layer, name: string, outline: Point[][]): Layer {
  const { x, y, width, height, rings } = centered(outline);
  if (!rings.length || Math.min(width, height) < 0.01)
    throw Error('Resultatet blir tomt. Kontrollera överlappning och lagerordning.');
  return layerBase('shape', name, {
    x,
    y,
    width,
    rings,
    style: first.style,
    color: first.color,
    accent: first.accent,
    ss: first.ss,
    material: first.material,
    extra: first.extra,
    seed: first.seed,
    limit: first.limit,
    side: first.side,
  });
}

// A punch is saved as independent dots. Reserve room now for every trial
// diameter available at export, without changing the actual hole or its SS.
const maxHole = new Map<string, number>(
  (profile.holePresets ?? []).map((p) => [p.stoneSize, Math.max(p.holeDiameterMm, ...p.calibrationValuesMm)])
);
const punchDiameter = (p: Stone) => Math.max(p.d, maxHole.get(p.ss) ?? 0);

function stencil(entries: Entry[], mode: 'mask' | 'punch', axis: number, reach: number) {
  const [base, top] = entries;
  if (entries.length !== 2 || !base.dots.length || !Number.isFinite(reach) || reach < 0 || reach > 20)
    throw Error('Välj ett strasslager underst och en mask överst. Räckvidden kan vara 0–20 mm.');
  const punch = mode === 'punch';
  let saved: Punch | undefined;
  let hit: (p: Stone) => boolean;
  if (top.rings.length && !top.layer.dots) {
    const [shape] = contours([top], axis);
    if(punch)saved={x:0,y:0,rings:shape,reach:0};
    if (shape.reduce((n, r) => n + r.length, 0) * base.dots.length > 50_000_000)
      throw Error('Maskens kontur är för komplex. Dela upp den i mindre delar.');
    const parts = shape.map((r) => ({ r, b: bounds(r) }));
    hit = (p) => {
      // Selection is centre-based. Punching clears the entire disk on
      // both outer edges and inner openings, including rounded SVG output.
      const clearance = punch ? punchDiameter(p) / 2 + reserve : 1e-8;
      let inside = false;
      for (const { b, r } of parts) {
        if (Math.abs(p.x - b.x) > b.w / 2 + clearance || Math.abs(p.y - b.y) > b.h / 2 + clearance) continue;
        if (r.some((a, i) => segmentDistance(p, a, r[(i + 1) % r.length]) <= clearance)) return true;
        if (pointInPolygon(p, r)) inside = !inside;
      }
      return inside;
    };
  } else {
    if (!top.dots.length) throw Error('Den övre masken saknar stenar.');
    const disk = (p: Stone) => ({ x: p.x, y: p.y, ss: p.ss, d: punchDiameter(p) });
    if(punch)saved={x:0,y:0,disks:top.dots.map(p=>({x:p.x,y:p.y,d:punchDiameter(p)})),reach:gap+reach};
    const d = base.dots.reduce((n, p) => Math.max(n, punch ? punchDiameter(p) : p.d), 1.5);
    const index = placements({
      ss: base.layer.ss,
      d,
      style: base.layer.style,
      gap: gap + reach,
      obstacles: punch ? top.dots.map(disk) : top.dots,
    });
    hit = (p) => !index.available(punch ? disk(p) : p);
  }
  const dots = base.dots.filter((p) => hit(p) === (mode === 'mask'));
  if (!dots.length) throw Error('Resultatet är tomt. Flytta masken eller välj motsatt läge.');
  return { ...flatten([{ ...base, dots }]), punch:saved, name: punch ? 'Utstansade stenar' : combineLabels[mode] };
}

function pieces(entries: Entry[], mode: CombineMode, axis: number, reach: number) {
  if (mode === 'mask' || mode === 'punch') return [stencil(entries, mode, axis, reach)];
  if (mode === 'flatten') return [flatten(entries)];
  if (mode === 'slice' && entries.length !== 2) throw Error('Skär två överlappande lager åt gången.');
  const shapes = contours(entries, axis);
  const first = entries[0].layer;
  if (mode !== 'slice') return [shapeLayer(first, combineLabels[mode], combineOutlines(mode, shapes))];

  // Keep the common region as a separate layer. Sharing cut edges would produce
  // duplicate tool paths, so centre an open row on the original selection.
  const middle = combineOutlines('intersect', shapes);
  if (!middle.length) throw Error('Välj två lager som överlappar.');
  const lower = combineOutlines('subtract', shapes);
  const upper = combineOutlines('subtract', [shapes[1], shapes[0]]);
  if (!lower.length && !upper.length) throw Error('Konturerna är identiska. Flytta isär lagren en bit.');
  const row = [
    ...(lower.length ? [shapeLayer(first, 'Undre delen', lower)] : []),
    shapeLayer(first, 'Gemensam del', middle),
    ...(upper.length ? [shapeLayer(entries[1].layer, 'Övre delen', upper)] : []),
  ];
  const centre = bounds(shapes.flat(2));
  let x = centre.x - (row.reduce((n, l) => n + l.width, 0) + 5 * (row.length - 1)) / 2;
  return row.map((l) => {
    const placed = { ...l, x: x + l.width / 2, y: centre.y };
    x += l.width + 5;
    return placed;
  });
}

/** Compute in world mm, bottom layer first. Keep hidden source layers for edits after reopening. */
export function combineLayers(
  p: Project,
  ids: readonly string[],
  mode: CombineMode,
  reach = 0
): { p: Project; id: string } {
  const chosen = new Set(ids);
  const layers = p.layers.filter((l) => chosen.has(l.id));
  if (
    layers.length < 2 ||
    layers.length !== ids.length ||
    !Object.hasOwn(combineLabels, mode) ||
    layers.some((l) => l.locked || l.hidden || l.side !== p.garment.side)
  )
    throw Error('Välj minst två synliga och olåsta lager på den här sidan.');
  if (layers.some((l) => l.protection || l.punch || l.kind === 'fabric' || l.font === arabicFont))
    throw Error('Skyddade motiv, arabisk text och All-over måste behålla sina egna kontroller.');
  const scene = assemble(p);
  const entries = scene.entries.filter((e) => chosen.has(e.layer.id));
  if (entries.length !== layers.length) throw Error('Kontrollera de markerade lagren före kombination.');
  const result = pieces(entries, mode, scene.face.x, reach);
  const next = add(
    { ...p, layers: p.layers.map((l) => (chosen.has(l.id) ? { ...l, hidden: true } : l)) },
    result
  );
  checkEditableProject(next);
  const output = next.layers.slice(p.layers.length);
  const id = (output.find((l) => l.name === 'Gemensam del') ?? output[0]).id;
  const preview = assemble(next);
  const locked = lockedFillError(p, next, scene, preview);
  if (locked) throw Error(locked);
  if (output.some((l) => preview.issueIds.has(l.id))) throw Error(preview.errors.join(' '));
  return { p: next, id };
}
