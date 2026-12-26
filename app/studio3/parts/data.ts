import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { segmentDistance } from '@/src/lib/rhinestone-engine/studio3';
import { placements, reserve } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { contains, models } from '../../../studio2/wardrobe';
import { garmentOrigin, ground, type Garment, type Face } from '../preview/ground';
import type { Point } from '../project';

type Side = Garment['side'];
type Disk = Point & { d: number };
export type Area = Point & { side: Side; label: string; w: number; h: number; round: boolean };
export type Mark = Point & { side: Side; label: string };
export type PanelLayout = { stamp: string; legs: boolean; split: boolean; marks: Mark[]; keep: Area[] };
export type Punch = Point & { reach: number; rings?: Point[][]; disks?: Disk[] };
const sides: Side[] = ['front', 'back'];
// Platen coordinates, in mm from the measured top centre of the current face.
function provenance(g: Garment) {
  return JSON.stringify([
    g.model,
    g.size,
    g.label?.name,
    g.label?.size,
    g.measurement?.w,
    g.measurement?.h,
    ...sides.map((side) => {
      const photo = g.photos?.[side];
      return photo && [photo.w, photo.h, photo.points];
    }),
  ]);
}
export function measureText(g: Garment) {
  const dims = g.photos?.[g.side] ?? g.measurement;
  const { face } = ground(g);
  return (
    (g.photos?.[g.side]
      ? 'Uppmätt foto'
      : dims
        ? g.label
          ? 'Mina plagg'
          : 'Eget mått'
        : 'Modellens uppskattning') +
    ' · ' +
    [face.w, face.h].map((n) => n.toLocaleString('sv-SE', { maximumFractionDigits: 1 })).join(' × ') +
    ' mm'
  );
}
const trousers = (g: Garment) =>
  ['jeans', 'bottom'].includes(models[g.model][1]) && models[g.model][7] !== 'skirt';
export function needsFit(plan: PanelLayout, g: Garment) {
  return plan.legs !== trousers(g) || plan.stamp !== provenance(g);
}
export function refitLayout(plan: PanelLayout, g: Garment, reuseMarks = false): PanelLayout {
  const base = makeLayout(g);
  const sameType = base.legs === plan.legs;
  return {
    ...base,
    marks: sameType && reuseMarks ? plan.marks : base.marks,
    keep: sameType ? plan.keep : [...base.keep, ...plan.keep],
    split: plan.split,
  };
}
export function makeLayout(g: Garment): PanelLayout {
  const legs = trousers(g);
  const marks: Mark[] = [],
    keep: Area[] = [];
  for (const side of sides) {
    const { face, zones } = ground({ ...g, side });
    const { w, h } = face,
      origin = garmentOrigin(face);
    const Y = (f: number) => Math.round(f * h),
      X = (f: number) => Math.round(f * w);
    for (const [i, label] of (legs
      ? ['Vänster ben', 'Mittsöm', 'Höger ben']
      : ['Vänster ärm', 'Mitt', 'Höger ärm']
    ).entries()) {
      const x = X((i - 1) * (legs ? 0.23 : 0.315));
      let y = Y(legs ? (i === 1 ? 0.14 : 0.36) : i === 1 ? 0.227 : 0.292);
      if (!contains(face, origin.x + x, origin.y + y, 1)) {
        const candidates = Array.from({ length: 99 }, (_, j) => Y((j + 1) / 100)).sort(
          (a, b) => Math.abs(a - y) - Math.abs(b - y),
        );
        y = candidates.find((v) => contains(face, origin.x + x, origin.y + v, 1)) ?? y;
      }
      marks.push({ label, side, x, y });
    }
    if (legs)
      for (const key of ['pL', 'pR']) {
        const pocket = zones[key];
        if (!pocket) continue;
        for (const sign of [-1, 1])
          keep.push({
            side,
            label: 'Nit',
            round: true,
            w: 14,
            h: 14,
            x: Math.round(pocket[1] - origin.x + sign * pocket[3] * 0.66),
            y: Math.round(pocket[2] - origin.y - pocket[4] * 0.82),
          });
      }
  }
  return { stamp: provenance(g), legs, split: true, marks, keep };
}
const finite = (v: number, lo = -3000, hi = 3000) => Number.isFinite(v) && v >= lo && v <= hi;
const xy = (point: Point) => point && finite(point.x) && finite(point.y);
function named(point: Mark) {
  return (
    xy(point) &&
    sides.includes(point.side) &&
    typeof point.label === 'string' &&
    !!point.label.trim() &&
    point.label.length <= 48
  );
}
export function validateLayout(p: PanelLayout) {
  if (
    !p ||
    typeof p.stamp !== 'string' ||
    p.stamp.length > 18000 ||
    typeof p.legs !== 'boolean' ||
    typeof p.split !== 'boolean' ||
    !Array.isArray(p.marks) ||
    p.marks.length < 6 ||
    p.marks.length > 60 ||
    !p.marks.every(named) ||
    !Array.isArray(p.keep) ||
    p.keep.length > 80 ||
    !p.keep.every(
      (a) =>
        named(a) &&
        finite(a.w, 0.5, 2000) &&
        finite(a.h, 0.5, 2000) &&
        typeof a.round === 'boolean' &&
        (!a.round || a.w === a.h),
    )
  )
    throw Error('Kontrollera plaggets passpunkter och fria områden.');
  for (const side of sides) {
    const [a, b, c] = p.marks.filter((m) => m.side === side);
    if (!a || !b || !c || a.x >= b.x || b.x >= c.x)
      throw Error('Ange tre passpunkter i ordning från vänster till höger.');
  }
}
export function validatePunch(p: Punch) {
  if (!xy(p) || !finite(p.reach, 0, 25) || (p.rings !== undefined) === (p.disks !== undefined))
    throw Error('Kontrollera den sparade skyddsytan.');
  if (
    p.rings &&
    Array.isArray(p.rings) &&
    p.rings.length &&
    p.rings.length <= 4096 &&
    p.rings.every((r) => Array.isArray(r) && r.length >= 3 && r.every(xy))
  )
    return p.rings.reduce((n, r) => n + r.length, 0);
  if (
    p.disks &&
    Array.isArray(p.disks) &&
    p.disks.length &&
    p.disks.length <= 80000 &&
    p.disks.every((d) => xy(d) && finite(d.d, 0.5, 12))
  )
    return p.disks.length;
  throw Error('Skyddsytan saknar giltig kontur eller hål.');
}
export function cutGuard(p: Punch, n: number) {
  if (p.disks) {
    const index = placements({
      style: 'line',
      ss: 'SS6',
      seed: 7,
      d: 12,
      gap: p.reach,
      obstacles: p.disks.map((q) => ({ x: q.x + p.x, y: q.y + p.y, d: q.d, ss: 'SS6' })),
    });
    return (q: Disk) => !index.available({ ...q, ss: 'SS6' });
  }
  const rings = p.rings!;
  if (rings.reduce((sum, r) => sum + r.length, 0) * n > 50000000)
    throw Error('För komplex utstansning. Dela upp skyddsytan.');
  const boxes = rings.map((r) =>
    r.reduce(
      (a, q) => [Math.min(a[0], q.x), Math.max(a[1], q.x), Math.min(a[2], q.y), Math.max(a[3], q.y)],
      [Infinity, -Infinity, Infinity, -Infinity],
    ),
  );
  return (q: Disk) => {
    const at = { x: q.x - p.x, y: q.y - p.y },
      radius = q.d / 2 + reserve + p.reach;
    let inside = false;
    for (const [i, r] of rings.entries()) {
      const [x0, x1, y0, y1] = boxes[i];
      if (at.x < x0 - radius || at.x > x1 + radius || at.y < y0 - radius || at.y > y1 + radius) continue;
      if (r.some((a, j) => segmentDistance(at, a, r[(j + 1) % r.length]) <= radius)) return true;
      if (pointInPolygon(at, r)) inside = !inside;
    }
    return inside;
  };
}
export function reserveArea(layout: PanelLayout, side: Side, face: Face) {
  const origin = garmentOrigin(face),
    areas = layout.keep.filter((a) => a.side === side);
  return (p: Disk) =>
    areas.some((a) => {
      const x = Math.abs(p.x - origin.x - a.x),
        y = Math.abs(p.y - origin.y - a.y);
      return a.round
        ? x * x + y * y <= (a.w / 2 + p.d / 2 + reserve) ** 2
        : Math.max(x - a.w / 2, 0) ** 2 + Math.max(y - a.h / 2, 0) ** 2 <= (p.d / 2 + reserve) ** 2;
    });
}
export const partLabels: Record<string, string> = {
  'vanster-ben': 'Vänster ben',
  'hoger-ben': 'Höger ben',
  'vanster-arm': 'Vänster ärm',
  'hoger-arm': 'Höger ärm',
  mitt: 'Mittstycke',
  nacke: 'Nacketikett',
};
export function partName(plan: PanelLayout, side: Side, p: Point, face: Face) {
  const [left, middle, right] = plan.marks.filter((m) => m.side === side);
  const x = p.x - face.x;
  if (plan.legs) return x < middle.x ? 'vanster-ben' : 'hoger-ben';
  return x < left.x ? 'vanster-arm' : x > right.x ? 'hoger-arm' : 'mitt';
}
export function pointBounds(plan: PanelLayout, g: Garment) {
  for (const side of sides) {
    const { face } = ground({ ...g, side });
    if (plan.marks.some((m) => m.side === side && (Math.abs(m.x) > face.w / 2 || m.y < 0 || m.y > face.h)))
      return 'En passpunkt ligger utanför plaggets mått.';
    const origin = garmentOrigin(face);
    const outside = plan.marks.find(
      (m) => m.side === side && !contains(face, m.x + origin.x, m.y + origin.y, 0.1),
    );
    if (outside)
      return (
        (side === 'front' ? 'Fram' : 'Bak') +
        ' · ' +
        outside.label +
        ' ligger utanför tyget. Flytta passpunkten.'
      );
  }
}
