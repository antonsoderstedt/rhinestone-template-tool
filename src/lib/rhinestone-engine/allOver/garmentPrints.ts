import type { Stone, StoneSizeId } from '../types/index';
import { getRecommendedHoleDiameter, getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { seededRandom } from './allOverShapes';
import { pen, drawBandana, drawPocket } from './printDrawing';
import { canOffset, type PrintDesign, printCell } from './printLibrary';
export { GARMENT_PRINTS, PRINT_GROUPS, findPrint } from './printLibrary';

export interface PrintOptions {
  design: PrintDesign;
  stoneSize: StoneSizeId;
  accentSize?: StoneSizeId;
  widthMm: number;
  heightMm: number;
  pitch: number;
  seed?: number;
  materialProfileId?: string;
  vertical?: boolean;
  mirror?: boolean;
  offset?: boolean;
  scale?: number;
}

const round = (v: number) => Math.round(v * 10000) / 10000;
const wrap = (v: number, w: number) => ((v % w) + w) % w;
const accents: Record<StoneSizeId, StoneSizeId> = {
  SS6: 'SS10',
  SS8: 'SS12',
  SS10: 'SS16',
  SS12: 'SS20',
  SS16: 'SS20',
  SS20: 'SS12',
};
export function printDefaults(
  design: PrintDesign,
  stoneSize: StoneSizeId,
  density: 'tight' | 'standard' | 'open' = 'standard',
): PrintOptions {
  const { id, group, w, h, factor } = design;
  const pitch = round(
    Math.max(
      getRecommendedHoleDiameter(stoneSize) * factor * { tight: 0.86, standard: 1, open: 1.28 }[density],
      getRecommendedHoleDiameter(stoneSize) + getMinimumEdgeSpacingMm() + 0.05,
    ),
  );
  const min = Math.ceil(pitch * 1.04);
  const base =
    group === 'pocket'
      ? Math.max(130, min * 20, Math.ceil((design.minSpan ?? 0) * pitch + getRecommendedHoleDiameter(stoneSize)))
      : id === 'scarf'
        ? Math.max(559, min * 66)
        : 270;
  return {
    design,
    stoneSize,
    pitch,
    accentSize: id === 'accent' || id === 'rain' ? accents[stoneSize] : undefined,
    widthMm: Math.max(id === 'heart-net' ? 231 : base, Math.ceil(w * pitch + 8)),
    heightMm:
      group === 'trim'
        ? Math.ceil(h * pitch + 6)
        : id === 'fade'
          ? 600
          : Math.max(id === 'heart-net' ? 275 : base, Math.ceil(h * pitch + 8)),
  };
}

export function garmentPrint(o: PrintOptions) {
  const { design: d, stoneSize, materialProfileId } = o;
  const vertical = d.group === 'trim' && o.vertical;
  const width = vertical ? o.heightMm : o.widthMm,
    height = vertical ? o.widthMm : o.heightMm;
  const hole = getRecommendedHoleDiameter(stoneSize, materialProfileId);
  const accentSize = ((d.id === 'accent' || d.id === 'rain') && o.accentSize) || stoneSize;
  const accentHole = getRecommendedHoleDiameter(accentSize, materialProfileId);
  const bridge = getMinimumEdgeSpacingMm(materialProfileId);
  const pitch = Math.max(
    o.pitch,
    hole + bridge + 0.004,
    d.id === 'accent' ? (hole + accentHole) / 2 + bridge + 0.004 : 0,
  );
  if (![width, height, pitch].every((v) => Number.isFinite(v) && v > 0) || Math.max(width, height) > 2000)
    throw RangeError('Check the sheet dimensions and spacing.');
  const random = seededRandom(o.seed ?? 1);
  const requestedScale =
    d.w && d.group !== 'denim' && Number.isFinite(o.scale) ? Math.max(1, Math.min(3, o.scale!)) : 1;
  const scale = d.id === 'checker' ? Math.round(requestedScale * 5) / 5 : requestedScale;
  const periodX = d.w * pitch * scale,
    periodY = d.group === 'trim' ? 0 : d.h * pitch * scale;
  const maxHole = Math.max(hole, accentHole);
  const cell = Math.max(pitch, maxHole + bridge + 0.002);
  type Spot = { x: number; y: number; diameter: number; size: StoneSizeId; ink?: string };
  const points: Spot[] = [];
  const buckets = new Map<number, Spot[]>();
  const repeats = periodX > 0;
  // Put copies of the neighbouring edge in the spatial index *before* accepting
  // the next stone. This also covers a diagonal neighbour at a four-way join.
  function add(u: number, v: number, accent = false) {
    const x = repeats ? wrap(u, d.w * scale) * pitch : u * pitch;
    const y = periodY ? wrap(v, d.h * scale) * pitch : v * pitch;
    const diameter = accent ? accentHole : hole;
    const key = Math.floor(x / cell) + 10000 * Math.floor(y / cell);
    for (const dx of [-1, 0, 1])
      for (const dy of [-10000, 0, 10000]) {
        for (const other of buckets.get(key + dx + dy) ?? []) {
          const min = Math.max(
            (diameter + other.diameter) / 2 + bridge + 0.002,
            pitch * (d.id === 'rain' || d.id === 'dust' ? 1 : 0.87),
          );
          if ((x - other.x) ** 2 + (y - other.y) ** 2 < min ** 2) return;
        }
      }
    const point = { x, y, diameter, ink: d.palette?.[accent ? 1 : 0], size: accent ? accentSize : stoneSize };
    points.push(point);
    if (points.length > 40000) throw RangeError('More than 40 000 stones. Use a smaller sheet or wider spacing.');
    const offsets = (n: number, p: number) => (!p ? [0] : [0, ...(n < cell ? [p] : []), ...(n > p - cell ? [-p] : [])]);
    for (const a of offsets(x, periodX))
      for (const b of offsets(y, periodY)) {
        const k = Math.floor((x + a) / cell) + 10000 * Math.floor((y + b) / cell);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k)!.push({ ...point, x: x + a, y: y + b });
      }
  }
  const brush = pen(add);
  const span = (Math.min(width, height) - hole) / pitch;
  if (repeats) {
    if (d.id === 'checker') {
      printCell({ ...d, w: Math.round(d.w * scale), h: Math.round(d.h * scale) }, brush, random);
    } else {
      const centre = canOffset(d.id);
      printCell(
        d,
        brush.local(centre ? (d.w * scale) / 2 : 0, centre ? (d.h * scale) / 2 : 0, scale),
        random,
        o.offset,
      );
    }
  } else if (d.id === 'fade') {
    // Evaluate the fade once over the full leg, even when the cutter will split it later.
    const w = (width - hole) / pitch,
      h = (height - hole) / pitch;
    for (let j = 0; j <= h; j++)
      for (let i = 0; i + (j % 2) * 0.5 <= w; i++) {
        if (random() < 0.09 + 0.91 * Math.exp((-4.2 * j) / h)) add(i + (j % 2) * 0.5, j);
      }
  } else if (d.id === 'scarf') {
    if (span < 60) throw RangeError('Minimum ' + Math.ceil(60 * pitch + hole) + ' mm');
    drawBandana(brush, span - 0.1);
  } else {
    const minimum = d.minSpan ?? 16;
    if (span < minimum - 1e-8) throw RangeError('Minimum ' + Math.ceil(minimum * pitch + hole) + ' mm');
    const face = brush.local(0, 0, span / 25);
    if (d.draw) d.draw(face);
    else drawPocket(face, d.id);
  }
  if (!points.length) throw RangeError('No complete design fits.');
  function fit(axis: 'x' | 'y', limit: number, period: number) {
    let lo = Infinity,
      hi = -Infinity;
    for (const p of points) {
      lo = Math.min(lo, p[axis] - p.diameter / 2);
      hi = Math.max(hi, p[axis] + p.diameter / 2);
    }
    const extent = hi - lo;
    const need = Math.max(period, extent);
    if (need > limit + 1e-6)
      throw RangeError(((axis === 'x') !== !!vertical ? '↔ ' : '↕ ') + Math.ceil(need) + ' mm minimum');
    const count = period ? 1 + Math.floor((limit - need + 1e-6) / period) : 1;
    return { count, shift: (limit - extent - period * (count - 1)) / 2 - lo, step: round(period * count) };
  }
  const X = fit('x', width, periodX),
    Y = fit('y', height, periodY);
  if (points.length * X.count * Y.count > 40000)
    throw RangeError('More than 40 000 stones. Use a smaller sheet or wider spacing.');
  const stones: Stone[] = [];
  for (let i = 0; i < X.count; i++)
    for (let j = 0; j < Y.count; j++)
      for (const p of points) {
        const x = p.x + i * periodX + X.shift,
          y = p.y + j * periodY + Y.shift;
        stones.push({
          id: 'print-' + (stones.length + 1),
          stoneSize: p.size,
          holeDiameterMm: p.diameter,
          center: {
            x: round(10 + (vertical ? height - y : o.mirror ? width - x : x)),
            y: round(10 + (vertical ? x : y)),
          },
          metadata: { placement: d.id, ...(p.ink ? { stoneColour: p.ink } : {}) },
        });
      }
  return { stones, pitch, stepX: vertical ? 0 : X.step, stepY: vertical ? X.step : Y.step };
}
