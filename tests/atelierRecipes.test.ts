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
    expect(applyIdea(r, {}, 'max 13 centimeter och under 180 stenar')).toMatchObject({
      width: 130,
      budget: 179,
    });
    expect(applyIdea(r, {}, 'Högst 12,52 cm med 200 SS6')).toMatchObject({
      width: 125,
      budget: 200,
      ss: 'SS6',
    });
  });
  it('binds grouped Swedish amounts, limits and relative changes to the right setting', () => {
    const r = cleanRecipe({ width: 160, budget: 300 });
    const propose = (text: string) => applyIdea(r, { width: 70, budget: 290 }, text);
    for (const amount of ['1 500', '1\u00a0500', '1\u202f500', '1500']) {
      expect(propose(amount + ' stenar')).toMatchObject({ budget: 1500 });
      expect(propose('Högst ' + amount + ' SS6')).toMatchObject({ budget: 1500, ss: 'SS6' });
    }
    expect(propose('SS6 100 stenar')).toMatchObject({ ss: 'SS6', budget: 100 });
    expect(propose('Under 1 200 stenar')).toMatchObject({ budget: 1199 });
    expect(propose('Minska antalet stenar med 20 % men behåll bredden')).toMatchObject({
      width: 160,
      budget: 240,
    });
    expect(propose('Bredd 16 cm, 50 % färre stenar')).toMatchObject({ width: 160, budget: 150 });
    expect(propose('Bredd 16 cm med 50 % färre stenar')).toMatchObject({ width: 160, budget: 150 });
    expect(propose('Öka bredden med 10 % och minska budgeten med 20 %')).toMatchObject({
      width: 176,
      budget: 240,
    });
    expect(propose('Behåll budgeten men gör vingarna 12,5 procent mindre')).toMatchObject({
      width: 140,
      budget: 300,
    });
    const edge = cleanRecipe({ width: 200, budget: 200 });
    expect(applyIdea(edge, {}, 'Öka bredden med 10 procent')).toMatchObject({ width: 220 });
    expect(applyIdea(edge, {}, 'Minska antalet stenar med 80 %')).toMatchObject({ budget: 40 });
    expect(() => propose('220,01 mm')).toThrow('220');
    expect(() => propose('1 501 stenar')).toThrow('1 500');
    expect(applyIdea(r, {}, 'Två fjärilar, 75 mm', true)).toMatchObject({width:75,pair:false});
    expect(() => propose('Två fjärilar, 85 mm')).toThrow('86');
    expect(propose('Två fjärilar, 86 mm, 40 stenar')).toMatchObject({ pair: true, width: 86, budget: 40 });
  });
  it.each([
    ['butterfly', 'en', 'fjäril', 'fjärilar'],
    ['heart', 'ett', 'hjärta', 'hjärtan'],
    ['bow', 'en', 'rosett', 'rosetter'],
    ['flame', 'en', 'flamma', 'flammor'],
    ['star', 'en', 'stjärna', 'stjärnor'],
    ['flower', 'en', 'blomma', 'blommor'],
    ['orbit', 'en', 'planet', 'planeter'],
    ['skull', 'en', 'dödskalle', 'dödskallar'],
    ['pocket', 'en', 'fickkant', 'fickkanter'],
    ['dragon', 'en', 'drake', 'drakar'],
    ['grid', 'ett', 'rutnät', 'rutnät'],
    ['zodiac', 'ett', 'stjärntecken', 'stjärntecken'],
  ])('recognizes single and paired %s motifs with optional adjectives', (kind, article, one, two) => {
    for (const pair of [false, true]) {
      const current = cleanRecipe({ pair, hue: 'blue' });
      for (const adjective of ['', 'rosa ', 'små rosa ']) {
        expect(applyIdea(current, { pair: false, kind: 'bow' }, 'två ' + adjective + two)).toMatchObject({
          kind,
          pair: true,
        });
        expect(applyIdea(current, { pair: true }, article + ' ' + adjective + one)).toMatchObject({
          kind,
          pair: false,
        });
      }
    }
  });
  it('keeps negative and positive detail instructions independent of the subject and copy count', () => {
    const r = cleanRecipe({ kind: 'dragon', decoration: 'sparkles', hue: 'blue', pair: true });
    const propose = (text: string) =>
      applyIdea(r, { kind: 'star', pair: false, hue: 'pink', decoration: 'stars' }, text);
    for (const detail of ['glitter', 'hjärtan', 'stjärnor']) {
      for (const action of ['Ta bort', 'utan']) {
        expect(propose(action + ' rosa ' + detail)).toMatchObject({
          kind: 'dragon',
          pair: true,
          hue: 'blue',
          decoration: 'none',
        });
      }
    }
    expect(propose('Två rosa fjärilar mot vit bakgrund')).toMatchObject({
      kind: 'butterfly',
      pair: true,
      hue: 'pink',
    });
    expect(propose('Ta bort rosa glitter mot vit bakgrund')).toMatchObject({
      kind: 'dragon',
      decoration: 'none',
    });
    expect(propose('2 st fjärilar')).toMatchObject({ pair: true, kind: 'butterfly', budget: r.budget });
    expect(propose('Lägg till 2 st rosa stjärnor')).toMatchObject({
      kind: 'dragon',
      decoration: 'stars',
      budget: r.budget,
    });
    expect(propose('Byt ut glittret mot två hjärtan')).toMatchObject({
      kind: 'dragon',
      decoration: 'hearts',
      pair: true,
    });
    expect(propose('Byt hjärtat mot en planet')).toMatchObject({ kind: 'orbit', pair: false });
    expect(propose('Ersätt fjärilen med en drake')).toMatchObject({ kind: 'dragon', pair: false });
    expect(propose('Lägg till ett rosa hjärta')).toMatchObject({
      kind: 'dragon',
      pair: true,
      decoration: 'hearts',
    });
    expect(propose('En fjäril med två små stjärnor')).toMatchObject({
      kind: 'butterfly',
      pair: false,
      decoration: 'stars',
    });
    expect(propose('Två fjärilar med ett hjärta')).toMatchObject({ pair: true, decoration: 'hearts' });
    expect(propose('Ta bort rosa glitter och lägg till blå hjärtan')).toMatchObject({
      hue: 'blue',
      decoration: 'hearts',
    });
    expect(() => propose('En eller två fjärilar')).toThrow('spegelpar');
    expect(() => propose('Med stjärnor men utan stjärnor')).toThrow('dekoration');
    expect(() => propose('Lägg till både stjärnor och hjärtan')).toThrow('dekoration');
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
