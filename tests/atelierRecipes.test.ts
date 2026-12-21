import { describe, expect, it } from 'vitest';
import {
  cleanRecipe,
  applyIdea,
  makeSeries,
  variations,
  descriptionFor,
  validImage,
} from '../studio2/atelierRecipes';
describe('a design stays editable across assistant, collection and canvas', () => {
  it('only carries allowed fields out of model replies and saved projects', () => {
    const r = cleanRecipe({
      width: 999,
      ss: 'SS14',
      style: 'constructor',
      sign: '__proto__',
      detail: null,
      seed: -1,
      hue: '<b>hi</b>',
      other: 'bad',
    });
    expect(r.width).toBe(220);
    expect(r.ss).toBe('SS10');
    expect(r.style).toBe('y2k');
    expect(r.sign).toBe('aries');
    expect(r.detail).toBe(2);
    expect(r.hue).toBe('pink');
    expect(r).not.toHaveProperty('other');
    expect(cleanRecipe(null)).toEqual(cleanRecipe({}));
    expect(validImage('https://elsewhere.test/img')).toBe(false);
    expect(validImage('data:image/svg+xml;base64,abc')).toBe(false);
  });
  it('preserves hard instructions when model suggestions differ', () => {
    const r = applyIdea(
      cleanRecipe({ kind: 'bow', seed: 42 }),
      { kind: 'butterfly', ss: 'SS6', width: 50, budget: 400 },
      'Två fjärilar, 12 cm, max 250 SS10'
    );
    expect(r).toMatchObject({ pair: true, kind: 'butterfly', width: 120, ss: 'SS10', budget: 250, seed: 42 });
    expect(applyIdea(r, { width: 180 }, 'Gör vingarna 20 procent större')).toMatchObject({
      width: 144,
      pair: true,
    });
    expect(applyIdea(r, { budget: 1050 }, '30 % färre stenar')).toMatchObject({ budget: 175 });
    expect(applyIdea(r, {}, 'En fjäril')).toMatchObject({ pair: false });
  });
  it('does not silently exceed a stated limit', () => {
    expect(() => applyIdea(cleanRecipe({}), {}, 'Max 20 stenar')).toThrow();
    expect(() => applyIdea(cleanRecipe({}), {}, 'En drake, 27 cm')).toThrow();
    expect(() => applyIdea(cleanRecipe({}), {}, 'Hjärta SS8')).toThrow();
  });
  it('distinguishes measurements with a decimal comma from an explicit stone budget', () => {
    const r = cleanRecipe({ width: 100, ss: 'SS16', budget: 230 });
    expect(applyIdea(r, { budget: 555 }, 'max 12,5 cm med SS 10 stenar')).toMatchObject({
      width: 125,
      budget: 230,
      ss: 'SS10',
    });
    expect(applyIdea(r, {}, 'max 13 centimeter och under 180 stenar')).toMatchObject({ width: 130, budget: 179 });
    expect(applyIdea(r, {}, 'Högst 12,52 cm med 200 SS6')).toMatchObject({ width: 125, budget: 200, ss: 'SS6' });
  });
  it('keeps preferences in related but distinct designs', () => {
    const r = cleanRecipe({ kind: 'pocket', style: 'gothic', hue: 'red', seed: 999999 });
    const group = makeSeries(r);
    expect(group[0]).toEqual(r);
    expect(new Set(group.map((x) => x.kind)).size).toBe(6);
    expect(group.every((x) => x.style === 'gothic' && x.hue === 'red')).toBe(true);
    expect(new Set(variations(r).map((x) => x.seed)).size).toBe(10);
    expect(descriptionFor(r)).toContain('gothic');
  });
});

import { buildMotif } from '../studio2/atelierBuilder';
import { spacingScale } from '../src/lib/rhinestone-engine/project/studioGeometry';
it('creates an actual mirrored pair in a single width and budget with production clearance', () => {
  for (const width of [86, 120, 190])
    for (const hole of [2.1, 3.43, 4.6]) {
      const r = cleanRecipe({ width, kind: 'butterfly', pair: true, budget: 127, wing: 'asymmetric' });
      const g = buildMotif(r, hole, 0.508);
      expect(g.width).toBeLessThanOrEqual(width + 0.001);
      expect(g.stones.length).toBeLessThanOrEqual(r.budget);
      const dots = g.stones.map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3), d: hole }));
      expect(spacingScale(dots, 0.508)).toEqual(1);
      expect(
        g.stones.every((p) => g.stones.some((q) => q.y === p.y && Math.abs(q.x + p.x - g.width) < 0.001))
      ).toBe(true);
    }
});
