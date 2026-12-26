import ClipperLib from 'clipper-lib';
import { outlineBounds } from '../combine/outlineBoolean';
import type { Point } from './spacing';

type Box = Point & { w: number; h: number };
export type Direction = 'left' | 'right' | 'above' | 'below';

// A single sheet per colour must preserve the visual stacking order of
// overlapping areas even when the same colour occurs again later.
export function vinylOrder(pieces: readonly { color: string; rings: Point[][] }[]) {
  const colours = pieces.map((p) => p.color.toLowerCase());
  const order = [...new Set(colours)];
  if (order.length === colours.filter((c, i) => c !== colours[i - 1]).length) return order;
  const below = new Map(order.map((c) => [c, new Set<string>()]));
  const paths = pieces.map((p) => ({
    box: outlineBounds(p.rings)!,
    rings: p.rings.map((r) => r.map((q) => ({ X: Math.round(q.x * 10000), Y: Math.round(q.y * 10000) }))),
  }));
  for (let i = 0; i < paths.length; i++) {
    const a = paths[i];
    for (let j = 0; j < i; j++) {
      const b = paths[j];
      if (
        colours[i] === colours[j] ||
        below.get(colours[i])!.has(colours[j]) ||
        b.box.maxX <= a.box.minX ||
        a.box.maxX <= b.box.minX ||
        b.box.maxY <= a.box.minY ||
        a.box.maxY <= b.box.minY
      )
        continue;
      const clip = new ClipperLib.Clipper(),
        result: ClipperLib.Paths = [];
      const parity = ClipperLib.PolyFillType.pftEvenOdd;
      clip.AddPaths(a.rings, ClipperLib.PolyType.ptSubject, true);
      clip.AddPaths(b.rings, ClipperLib.PolyType.ptClip, true);
      if (!clip.Execute(ClipperLib.ClipType.ctIntersection, result, parity, parity))
        throw Error('Kontrollera färgernas överlapp.');
      if (result.length) below.get(colours[i])!.add(colours[j]);
    }
  }
  const sorted: string[] = [];
  while (below.size) {
    const colour = order.find((c) => below.get(c)?.size === 0);
    if (!colour)
      throw Error(
        'Motstridig färgordning för ' +
          [...below.keys()].join(', ') +
          '. Ordna lagren färgvis eller flytta isär dem.',
      );
    sorted.push(colour);
    below.delete(colour);
    for (const group of below.values()) group.delete(colour);
  }
  return sorted;
}

function verify(box: Box) {
  if (![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0 || box.h <= 0)
    throw Error('Kontrollera delens mått.');
}

// HTV's non-zero winding accepts overlapping subpaths. Normalise them before
// importing into the even-odd Studio 3 renderer. Use the cut precision in mm.
export function vinylRings(rings: readonly (readonly Point[])[]) {
  const units = 10_000;
  if (!rings.length || rings.reduce((n, r) => n + r.length, 0) > 32000)
    throw Error('Dela upp den detaljerade HTV-formen före överföring.');
  const clip = new ClipperLib.Clipper();
  const output: ClipperLib.Paths = [];
  for (const ring of rings) {
    if (
      ring.length < 3 ||
      !ring.every(
        (p) =>
          Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 10000 && Math.abs(p.y) <= 10000,
      ) ||
      !clip.AddPath(
        ring.map(({ x, y }) => ({ X: Math.round(x * units), Y: Math.round(y * units) })),
        ClipperLib.PolyType.ptSubject,
        true,
      )
    )
      throw Error('En vinylkontur saknar en sluten yta.');
  }
  const fill = ClipperLib.PolyFillType.pftNonZero;
  if (!clip.Execute(ClipperLib.ClipType.ctUnion, output, fill, fill) || !output.length)
    throw Error('Kontrollera de överlappande vinylkonturerna.');
  return output.map((r) => r.map((p) => ({ x: p.X / units, y: p.Y / units })));
}

// All guides on a side share a frame. The asymmetric L of marks identifies
// the top left after turning the carrier over. Marks are guide marks only.
export function commonFrame(boxes: readonly Box[]): Box {
  if (!boxes.length) throw Error('Välj minst ett ark.');
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const box of boxes) {
    verify(box);
    const { x, y, w, h } = box;
    l = Math.min(l, x - w / 2);
    t = Math.min(t, y - h / 2);
    r = Math.max(r, x + w / 2);
    b = Math.max(b, y + h / 2);
  }
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l + 20, h: b - t + 20 };
}
export function registrationMarks(frame: Box): Point[] {
  verify(frame);
  const x = frame.x - frame.w / 2 + 4,
    y = frame.y - frame.h / 2 + 4;
  return [
    { x, y },
    { x: x + frame.w - 8, y },
    { x, y: y + frame.h - 8 },
  ];
}
export function projectToSheet(point: Point, sheet: Box, mirror: boolean): Point {
  verify(sheet);
  return { x: sheet.w / 2 + (point.x - sheet.x) * (mirror ? -1 : 1), y: sheet.h / 2 + point.y - sheet.y };
}
export function placeByGap(fixed: Box, moving: Box, clearance: number, direction: Direction): Point {
  verify(fixed);
  verify(moving);
  if (!Number.isFinite(clearance) || clearance < 0 || clearance > 250)
    throw Error('Välj ett mellanrum mellan 0 och 250 mm.');
  const dx = (fixed.w + moving.w) / 2 + clearance,
    dy = (fixed.h + moving.h) / 2 + clearance;
  return {
    x: fixed.x - moving.x + (direction === 'left' ? -dx : direction === 'right' ? dx : 0),
    y: fixed.y - moving.y + (direction === 'above' ? -dy : direction === 'below' ? dy : 0),
  };
}
