import { expect, it } from 'vitest';
import { detectDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { planDots } from '../app/studio3/ideas/patterns';

function patternSource(light: boolean) {
  const widthPx = 360,
    heightPx = 420;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < widthPx; x++) {
      const fg = ((x % 20) - 10) ** 2 + ((y % 20) - 10) ** 2 <= 16;
      const i = (x + widthPx * y) * 4;
      rgba.fill(light === fg ? 255 : 0, i, i + 3);
    }
  }
  return { widthPx, heightPx, rgba };
}

it.each([true, false])('keeps every detected dot with physical SS6 holes (light=%s)', (light) => {
  const pattern = detectDotPattern(patternSource(light));
  expect(pattern?.points).toHaveLength(18 * 21);
  const before = structuredClone(pattern);
  const result = planDots(pattern!, 'Mall', 'SS6');
  for (const { item } of result) {
    expect(item.dots).toHaveLength(18 * 21);
    expect(item.ss).toBe('SS6');
    expect(item.displayDiameter).toBe(2);
    expect(
      item.dots.every((dot) => dot.color === '#ffffff' && dot.d === getRecommendedHoleDiameter('SS6')),
    ).toBe(true);
    expect(collisions(item.dots, getDefaultMaterialProfile().minimumEdgeSpacingMm)).toEqual([]);
    expect(item.height).toBeGreaterThan(item.width);
  }
  expect(pattern).toEqual(before);
});
it('preserves relative distances for the exact mode and rechecks spacing for larger stones', () => {
  const pattern = detectDotPattern(patternSource(true))!;
  const exact = planDots(pattern, 'Mall', 'SS6').find((option) => option.id === 'exact')!.item;
  const wider = planDots(pattern, 'Mall', 'SS16').find((option) => option.id === 'exact')!.item;
  expect(wider.width).toBeGreaterThan(exact.width);
  for (const item of [exact, wider]) {
    const { x, y } = item.dots[0];
    const { x: ox, y: oy } = pattern.points[0];
    const ratio = (item.width - item.dots[0].d) / (17 * 20);
    item.dots.forEach((p, i) => {
      expect(p.x - x).toBeCloseTo((pattern.points[i].x - ox) * ratio, 2);
      expect(p.y - y).toBeCloseTo((pattern.points[i].y - oy) * ratio, 2);
    });
  }
});

it('keeps crowded points in the compact option and shows a faithful physical alternative', () => {
  const points = Array.from({ length: 100 }, (_, i) => ({
    x: 10 + 60 * (i % 10),
    y: 10 + 60 * Math.floor(i / 10),
  }));
  points.push({ x: 15, y: 10 });
  const pattern = { points, widthPx: 580, heightPx: 580, diameter: 2, inverted: true };
  const plans = planDots(pattern, 'Mönster', 'SS6');
  expect(plans.map((p) => p.id)).toEqual(['compact', 'exact', 'faithful']);
  const [compact, exact, faithful] = plans;
  expect(compact.item.height).toBeCloseTo(274, 2);
  expect(compact.maxMove).toBeGreaterThan(0);
  expect(exact.maxMove).toBe(0);
  expect(exact.item.width).toBeGreaterThan(compact.item.width);
  expect(faithful.item.dots[1].x - faithful.item.dots[0].x).toBeCloseTo(
    (60 * faithful.item.displayDiameter) / pattern.diameter,
  );
  expect(faithful.item.width).toBeCloseTo(540 + getRecommendedHoleDiameter('SS6'));
  for (const { item } of plans) {
    expect(item.dots.length).toBe(points.length);
    expect(collisions(item.dots, getDefaultMaterialProfile().minimumEdgeSpacingMm)).toEqual([]);
  }
});

it.each([0, 0.0001, 0.001])('keeps nearly vertical seams at a safe physical scale (%s)', (dx) => {
  const points = Array.from({ length: 10 }, (_, i) => ({ x: 50 + (i % 2) * dx, y: 12 + i * 10 }));
  const plans = planDots({ widthPx: 100, heightPx: 120, diameter: 5, inverted: false, points }, 'Söm', 'SS6');
  expect(plans[0].item.height).toBeCloseTo(30.035, 2);
  expect(plans[1].item.height).toBeCloseTo(38.54, 2);
});
