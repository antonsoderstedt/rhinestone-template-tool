import { productionPlan } from '../src/lib/rhinestone-engine/split/productionPlan';
import { buildPartTemplate } from '../src/lib/rhinestone-engine/split/splitForMat';
import { transferGuide } from '../app/editor/properties/transferGuide';
import { createAllOverTemplate } from '../src/lib/rhinestone-engine/allOver/allOverTemplate';
import { createBasicSvgExport } from '../src/lib/rhinestone-engine/export/svgExport';
import { verifyCutSheets } from '../src/lib/rhinestone-engine/exportQa/cutSheets';
import { describe, it, expect } from 'vitest';
import { GARMENT_PRINTS, garmentPrint, printDefaults } from '../src/lib/rhinestone-engine/allOver/garmentPrints';
import { getMinimumCenterDistance } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import type { StoneSizeId } from '../src/lib/rhinestone-engine/types';

const sizes: StoneSizeId[] = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'];
describe('Garment collection', () => {
  for (const design of GARMENT_PRINTS)
    it(design.id + ' keeps complete holes, including across both joins and the corner', () => {
      for (const size of sizes)
        for (const density of ['tight', 'standard', 'open'] as const) {
          const o = printDefaults(design, size, density);
          const sheet = garmentPrint({ ...o, offset: density === 'tight' });
          const { stones, stepX, stepY } = sheet;
          expect(stones.length).toBeGreaterThan(5);
          const buckets = new Map<number, number[][]>();
          for (const dx of stepX ? [0, stepX] : [0])
            for (const dy of stepY ? [0, stepY] : [0])
              for (const s of stones) {
                const r = s.holeDiameterMm / 2;
                const x = s.center.x - 10,
                  y = s.center.y - 10;
                if (x < r - 1e-5 || y < r - 1e-5 || x + r > o.widthMm + 1e-5 || y + r > o.heightMm + 1e-5)
                  throw Error('outside ' + [size, density, x, y]);
                const key = Math.floor((x + dx) / 8) + 10000 * Math.floor((y + dy) / 8);
                for (const a of [-1, 0, 1])
                  for (const b of [-10000, 0, 10000]) {
                    for (const p of buckets.get(key + a + b) ?? []) {
                      if (Math.hypot(p[0]! - x - dx, p[1]! - y - dy) < getMinimumCenterDistance(p[2]!, r) - 1e-7)
                        throw Error('collision ' + [size, density, x, y, dx, dy, p]);
                    }
                  }
                if (!buckets.has(key)) buckets.set(key, []);
                buckets.get(key)!.push([x + dx, y + dy, r]);
              }
        }
    });
});

function template(id: string) {
  const o = printDefaults(GARMENT_PRINTS.find((d) => d.id === id)!, 'SS10');
  return createAllOverTemplate({
    id,
    name: id,
    pattern: 'motifs',
    stoneSize: o.stoneSize,
    widthMm: o.widthMm,
    heightMm: o.heightMm,
    densityPreset: 'custom',
    customSpacingMm: o.pitch,
    style: { printId: id, accentSize: o.accentSize },
  });
}
it('reads back all actual SVGs after rounding, with no registration graphics in the cut', () => {
  const settings = { uncalibratedOverride: true };
  for (const design of GARMENT_PRINTS) {
    const t = template(design.id);
    const svg = createBasicSvgExport(t, settings);
    expect(svg).not.toMatch(/<(rect|path|image|use|text)\b/);
    expect(verifyCutSheets(t, [svg], settings).count).toBe(t.stones.length);
  }
}, 20000);
it('refuses a seam collision even if the single sheet is safe', () => {
  const t = template('classic');
  t.metadata!.repeatStepX = Number(t.metadata!.repeatStepX) - Number(t.metadata!.resolvedSpacingMm);
  const settings = { uncalibratedOverride: true };
  expect(() => verifyCutSheets(t, [createBasicSvgExport(t, settings)], settings)).toThrow(/spacing/);
});
it('rotates a trim with its repeat and keeps the seed stable', () => {
  const o = printDefaults(GARMENT_PRINTS.find((d) => d.id === 'charm')!, 'SS8');
  const a = garmentPrint(o),
    b = garmentPrint({ ...o, widthMm: o.heightMm, heightMm: o.widthMm, vertical: true });
  expect(a.stepX).toBe(b.stepY);
  expect(b.stepX).toBe(0);
  expect(b.stones.length).toBe(a.stones.length);
  expect(template('rain')).toEqual(template('rain'));
});
it('refuses partial motifs and oversized jobs', () => {
  const o = printDefaults(GARMENT_PRINTS.find((d) => d.id === 'flight')!, 'SS8');
  expect(() => garmentPrint({ ...o, widthMm: 15 })).toThrow(/minimum/);
  expect(() => garmentPrint({ ...o, design: GARMENT_PRINTS[0], widthMm: 2000, heightMm: 2000 })).toThrow(/40 000/);
});

it('keeps complete hearts at the edges unless an offset is requested', () => {
  const o = printDefaults(GARMENT_PRINTS.find((d) => d.id === 'hearts')!, 'SS10');
  const t = garmentPrint(o),
    v = garmentPrint({ ...o, offset: true });
  expect(t.stones).not.toEqual(v.stones);
  expect(t.stones.length).toBe(v.stones.length);
  const xs = t.stones.map((s) => s.center.x);
  expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(t.stepX - 4 * o.pitch);
});

it.each(['scarf', 'fade', 'accent', 'rain'])('verifies all parts together after splitting %s', (id) => {
  const t = template(id),
    plan = productionPlan(t, 280, 280, 5);
  expect(plan.parts.length).toBeGreaterThan(1);
  const opts = { uncalibratedOverride: true, paddingMm: 5, decimalPlaces: 6 };
  const files = plan.parts.map((p) => createBasicSvgExport(buildPartTemplate(t, plan, p), opts));
  expect(verifyCutSheets(t, files, { ...opts, separateLayers: true }).count).toBe(t.stones.length);
});
it('prints the true transfer step and both sides of the seam on paper', () => {
  const o = printDefaults(GARMENT_PRINTS.find((d) => d.id === 'hearts')!, 'SS10');
  const layout = garmentPrint(o),
    guide = transferGuide(layout, true);
  expect(guide).toContain(layout.stepX + ' mm');
  expect(guide).toContain(layout.stepY + ' mm');
  expect(guide).toContain('50 mm');
  expect(guide).toContain('fill="white"');
  expect(guide).toContain('fill="#171725"');
  expect(guide.match(/<svg /g)).toHaveLength(2);
});

it('keeps stable unique print ids and mirrors pockets without resampling the stones', () => {
  expect(new Set(GARMENT_PRINTS.map((d) => d.id)).size).toBe(GARMENT_PRINTS.length);
  for (const design of GARMENT_PRINTS.filter((d) => d.group === 'pocket')) {
    const options = printDefaults(design, 'SS10');
    const original = garmentPrint(options);
    const reverse = garmentPrint({ ...options, mirror: true });
    expect(reverse.stones.length).toBe(original.stones.length);
    for (const [i, stone] of original.stones.entries()) {
      const mirrored = reverse.stones[i]!;
      expect(mirrored.center.y).toBe(stone.center.y);
      expect(mirrored.center.x + stone.center.x).toBeCloseTo(options.widthMm + 20, 3);
    }
  }
});

it('uses a 55 mm heart repeat and full diagonals at standard SS6, through the editor template', () => {
  const d = GARMENT_PRINTS.find((d) => d.id === 'heart-net')!;
  const o = printDefaults(d, 'SS6');
  const sheet = createAllOverTemplate({
    id: d.id,
    name: d.en,
    pattern: 'motifs',
    stoneSize: o.stoneSize,
    widthMm: o.widthMm,
    heightMm: o.heightMm,
    densityPreset: 'custom',
    customSpacingMm: o.pitch,
    style: { printId: d.id },
  });
  expect(sheet.metadata).toMatchObject({ repeatStepX: 220, repeatStepY: 275 });
  expect(sheet.stones).toHaveLength(4 * 5 * 2 * (12 + 2 * 5));
  const coords = new Set(sheet.stones.map(({ center: c }) => [c.x.toFixed(3), c.y.toFixed(3)].join(',')));
  for (const { center: c } of sheet.stones.slice(0, 44)) {
    expect(coords.has([(c.x + 55).toFixed(3), c.y.toFixed(3)].join(','))).toBe(true);
    expect(coords.has([c.x.toFixed(3), (c.y + 55).toFixed(3)].join(','))).toBe(true);
  }
});
it('keeps every letter dot even with large stones, and rejects undersized lettering', () => {
  const d = GARMENT_PRINTS.find((d) => d.id === 'off-duty')!;
  for (const size of sizes)
    for (const density of ['tight', 'standard', 'open'] as const) {
      const o = printDefaults(d, size, density);
      expect(garmentPrint(o).stones).toHaveLength(100);
      expect(() => garmentPrint({ ...o, widthMm: 23 * o.pitch })).toThrow(/Minimum/);
    }
});
it('preserves both devil heart colours without changing stone size', () => {
  const stones = template('devil-heart').stones;
  expect(new Set(stones.map((s) => s.metadata?.stoneColour))).toEqual(new Set(['#f5f5ff', '#e93147']));
  expect(new Set(stones.map((s) => s.stoneSize))).toEqual(new Set(['SS10']));
});
it('keeps all twelve signs individually accessible by stable IDs', () => {
  expect(new Set(GARMENT_PRINTS.map((d) => d.id)).size).toBe(GARMENT_PRINTS.length);
  expect(GARMENT_PRINTS.filter((d) => d.id.startsWith('zodiac-'))).toHaveLength(12);
});
