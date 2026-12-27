import { expect, it } from 'vitest';
import { groupDots, fitGroups } from '../src/lib/rhinestone-engine/studio3/dotGroups';
import { getRecommendedHoleDiameter } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
import type { DotCandidate } from '../src/lib/rhinestone-engine/studio3/dotPattern';

const points = Array.from(
  { length: 378 },
  (_, i): DotCandidate => ({
    x: 100 + 12 * (i % 18),
    y: 32 + 12 * Math.floor(i / 18),
    rgb: i % 2 ? [255, i % 5, 0] : [255, 255, 255],
    diameter: i % 2 ? 5.6 : 4,
    uncertain: false,
  }),
);
it('keeps two colour and diameter groups and uses real cut diameters', () => {
  const before = structuredClone(points);
  const { groups, indices } = groupDots(points);
  expect(groups.map((g) => g.count)).toEqual([189, 189]);
  expect(groups.map((g) => g.ss)).toEqual(['SS6', 'SS10']);
  expect(groupDots(points)).toEqual({ groups, indices });
  const fit = fitGroups(points, indices, groups, 400, 200);
  expect(fit.dots).toHaveLength(378);
  expect(fit.dots[1].x - fit.dots[0].x).toBeCloseTo(6);
  expect(fit.width).toBeCloseTo(
    102 + (getRecommendedHoleDiameter('SS6') + getRecommendedHoleDiameter('SS10')) / 2,
  );
  expect(fit.dots[3]).toMatchObject({
    color: groups[1].color,
    ss: 'SS10',
    d: getRecommendedHoleDiameter('SS10'),
  });
  expect(collisions(fit.dots, 0.508)).toEqual([]);
  expect(points).toEqual(before);
  expect(() => fitGroups(points, indices, groups, 400, 45)).toThrow(/täta/);
});
it('finds the limiting pair including a larger stone, vertical runs and duplicates', () => {
  const sample = points
    .slice(0, 4)
    .map((p, i) => ({ ...p, x: 3, y: [0, 10, 40, 51][i]!, diameter: i < 2 ? 4 : 8 }));
  const { groups, indices } = groupDots(sample);
  const exact = fitGroups(sample, indices, groups, 50);
  const d = exact.dots[3].d;
  expect(exact.width).toBeCloseTo(d);
  expect(exact.dots[3].y - exact.dots[2].y - d).toBeCloseTo(0.515, 3);
  expect(collisions(exact.dots, 0.508)).toEqual([]);
  expect(() => fitGroups([sample[0], sample[0]], [0, 0], groups, 50)).toThrow(/samma/);
  expect(() => fitGroups([], [], [], 50)).toThrow();
});
it('keeps sizes and colours independent and lets the user change one group only', () => {
  const mixed = points.slice(0, 4).map((p, i) => ({ ...p, diameter: i < 2 ? 5 : 8 }));
  const { groups, indices } = groupDots(mixed);
  expect(groups).toHaveLength(4);
  groups[1] = { ...groups[1], ss: 'SS20', color: '#123456' };
  const fit = fitGroups(mixed, indices, groups, 400);
  expect(fit.dots[1]).toMatchObject({ ss: 'SS20', color: '#123456' });
  expect(fit.dots[3].color).not.toBe('#123456');
  expect(() => fitGroups(mixed, indices, groups, 400, Infinity)).toThrow();
  expect(() => fitGroups(mixed, [], groups, 400)).toThrow();
});

it('can distinguish all six production sizes when requested', () => {
  const series = [20, 24, 28, 31, 39, 47].map((diameter, i) => ({ ...points[2 * i], diameter }));
  const result = groupDots(series, 'fine');
  expect(result.groups.map((g) => g.ss)).toEqual(['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20']);
  expect(groupDots(series, 'single').groups).toHaveLength(1);
});

it('rejects unsafe scales even in a tightly cropped field', () => {
  const { groups, indices } = groupDots(points);
  expect(() => fitGroups(points, indices, groups, 401, { factor: 0 })).toThrow();
  expect(() => fitGroups(points, indices, groups, 401, { factor: 0.01 })).toThrow();
});

it('does not infer six sizes from a continuous spread of compressed dot measurements',()=>{
 const spread=points.map((p,i)=>({...p,diameter:1.45+2.8*i/points.length}));
 expect(groupDots(spread).groups).toHaveLength(2);
 expect(groupDots(spread,'fine').groups.length).toBeGreaterThan(2);
});
