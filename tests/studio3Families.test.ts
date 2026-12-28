import './studio3FamilyPack';
import { strFromU8, unzipSync } from 'fflate';
import { alphabetStencilZip, stencilIssue, stencilPlan, stencilZip } from '../app/studio3/alphabets/stencils';
import { describe, expect, it, vi } from 'vitest';
import { bounds, holes } from '../app/studio3/project';
import { editLetters, planLetters, wordDots } from '../app/studio3/alphabets/build';
import { initialDesign, type LetterDesign, validateLetterDesign } from '../app/studio3/alphabets/data';
import {
  familyDesign,
  familyFaces,
  familyId,
  hasFamilyPack,
  sportExtra,
  withSportExtra,
  type FamilyId,
} from '../app/studio3/alphabets/families';

const design = (word: string, id: FamilyId) => familyDesign({ ...initialDesign, word }, id);
const dots = async (d: LetterDesign) => wordDots(await planLetters(d), d);
const width = async (d: LetterDesign) => bounds(await dots(d)).w + holes[d.ss];
const installed = (await vi.importActual<{ default: unknown }>('../app/studio3/alphabets/localFaces'))
  .default;

describe('Studio 3 · SS10 families', () => {
  it('recognises each saved face, without mistaking an edited alphabet for the original', async () => {
    expect(hasFamilyPack).toBe(true);
    expect(familyFaces.map((f) => f.variant)).toEqual([
      'Skrivstil',
      'Fylld',
      'Tvåfärgad',
      'Kontur',
      'Enkelrad',
    ]);
    for (const face of familyFaces) {
      const d = design(face.sample, face.id);
      validateLetterDesign(d);
      expect(d.ss).toBe('SS10');
      const reopened: LetterDesign = JSON.parse(JSON.stringify(d));
      expect(familyId(reopened)).toBe(face.id);
      expect(await dots(reopened)).toEqual(await dots(d));
      reopened.glyphs[0].points[0].x++;
      expect(familyId(reopened)).toBeUndefined();
    }
  });

  it('keeps the joins on the left glyph, breaking them at a space', async () => {
    const d = design('Ha', 'queen');
    const joined = await planLetters(d);
    const plain = await planLetters({ ...d, word: 'H a' });
    if (joined.kind !== 'cards' || plain.kind !== 'cards') throw Error('Förväntade kort.');
    expect(joined.parts[0].count - plain.parts[0].count).toBe(d.kerning!.joins!.Ha.length);
    expect(joined.parts[1]).toEqual(plain.parts[1]);
    expect(sportExtra(d)).toBeUndefined();
    expect(editLetters(d, { word: 'Sulay' }).word).toBe('Sulay');
    if (installed) {
      expect(Object.keys(d.kerning!.joins!)).toHaveLength(1405);
      expect(Object.keys(d.kerning!.pairs)).toHaveLength(2704);
      for (const [word, n] of [
        ['Queen', 110],
        ['Habibi', 148],
        ['Sulay', 119],
      ] as const)
        expect(await dots({ ...d, word })).toHaveLength(n);
    }
  });

  it('sets +5 mm for every Sport face and preserves manual spacing per variant', async () => {
    for (const face of familyFaces.slice(1)) {
      const d = design('Love', face.id);
      expect(d.word).toBe('LOVE');
      expect(editLetters(d, { word: 'team' }).word).toBe('TEAM');
      expect(sportExtra(d)).toBe(5);
      expect((await width(d)) - (await width(withSportExtra(d, 0)))).toBeCloseTo(15, 5);
      expect((await width(withSportExtra(d, 15))) - (await width(d))).toBeCloseTo(30, 5);
      const changed = withSportExtra({ ...d, pairs: [2], widthOverride: 200 }, 6.5);
      expect(changed.pairs).toEqual([2]);
      expect(changed.widthOverride).toBe(0);
      expect(sportExtra(familyDesign(changed, 'sport-line'))).toBe(6.5);
      expect(sportExtra(familyDesign(changed, 'sport-filled'))).toBe(6.5);
      for (const v of [-1, 5.25, 16, NaN]) expect(() => withSportExtra(d, v)).toThrow(/0–15/);
      await expect(dots({ ...d, word: 'Å' })).rejects.toThrow(/Å/);
      await expect(dots({ ...d, pairs: [-50] })).rejects.toThrow();
    }
  });

  it('uses identical hole centres for one and two colours', async () => {
    const filled = await dots(design('LOVE', 'sport-filled'));
    const duo = await dots(design('LOVE', 'sport-duo'));
    const outline = await dots(design('LOVE', 'sport-outline'));
    const line = await dots(design('LOVE', 'sport-line'));
    const centres = (ps: typeof duo) => ps.map(({ x, y }) => [x, y]);
    expect(centres(duo)).toEqual(centres(filled));
    expect(centres(duo.filter((p) => p.channel === 2))).toEqual(centres(outline));
    expect(line.length).toBeLessThan(outline.length);
    if (installed) {
      expect([filled.length, outline.length, line.length]).toEqual([308, 211, 97]);
      expect(bounds(duo).w + holes.SS10).toBeCloseTo(185.18, 2);
      expect(bounds(line).w + holes.SS10).toBeCloseTo(136.7733, 4);
    }
  });
});

describe('Studio 3 · reusable SS10 cards and A4 guides', () => {
  it('reuses repeated letters and places the actual joining dots, including manual offsets', async () => {
    const d = { ...design('Ha Ha', 'queen'), pairs: [1, 0, 2] };
    const z = await stencilPlan(d);
    expect(z.steps.map((c) => c.kind)).toEqual(['letter', 'letter', 'letter', 'letter', 'join', 'join']);
    expect(z.steps[0].key).toBe(z.steps[2].key);
    expect(z.steps[4].key).toMatch(/^Skarv-Stor-H_Liten-a/);
    const all = await dots(d);
    expect(z.steps.flatMap((s) => s.dots)).toHaveLength(all.length);
    const centres = (points: typeof all) =>
      points.map((p) => [p.x.toFixed(4), p.y.toFixed(4)].join(',')).sort();
    expect(centres(z.steps.flatMap((s) => s.dots))).toEqual(centres(all));
    if (installed) {
      const habibi = await stencilPlan(design('Habibi', 'queen'));
      expect(habibi.unique.size).toBe(5);
      expect(habibi.steps).toHaveLength(7);
    }
  });

  it('ships every standalone letter once, using the same reusable cards as a placed word', async () => {
    for (const face of familyFaces) {
      const d = design(face.sample, face.id);
      const kit = unzipSync(alphabetStencilZip({ ...d, word: 'PRIVATE NAME', bend: 10 }));
      const n = face.id === 'queen' || face.id === 'sport-duo' ? 52 : 26;
      expect(Object.keys(kit).filter((key) => key.startsWith('Kort/'))).toHaveLength(n);
      expect(Object.keys(kit).some((key) => key.includes('Skarv'))).toBe(false);
      expect(strFromU8(kit['LAS-MIG.txt'])).not.toContain('PRIVATE NAME');
      for (const [name, svg] of (await stencilPlan(d)).unique) {
        if (!name.startsWith('Skarv')) expect(strFromU8(kit['Kort/' + name + '.svg'])).toBe(svg);
      }
    }
  });

  it('keeps the same frame for both colours, with identical cards at every letter spacing', async () => {
    const d = design('LOVE', 'sport-duo');
    const plan = await stencilPlan(d);
    const wide = await stencilPlan(withSportExtra(d, 10));
    expect(plan.unique).toEqual(wide.unique);
    expect(wide.steps[3].frame.left - plan.steps[3].frame.left).toBeCloseTo(15);
    for (let i = 0; i < 4; i++) {
      expect(plan.steps[i].frame).toEqual(plan.steps[i + 4].frame);
      expect(plan.steps[i].kind).toBe('rim');
      expect(plan.steps[i + 4].kind).toBe('centre');
    }
    const files = unzipSync(await stencilZip(d));
    const rim = strFromU8(files['Helt-ord/Kant.svg']),
      centre = strFromU8(files['Helt-ord/Mitt.svg']);
    expect(rim.match(/<polygon[^>]+>/)?.[0]).toBe(centre.match(/<polygon[^>]+>/)?.[0]);
    expect((rim + centre).match(/<circle /g)).toHaveLength(plan.dots.length);
    expect(Object.keys(files).filter((n) => n.startsWith('Kort/'))).toHaveLength(8);
    for (const [key, content] of Object.entries(files)) {
      if (!key.endsWith('.svg')) continue;
      const svg = strFromU8(content);
      expect(svg).toMatch(/^<svg [^>]*width="[0-9.]+mm" height="[0-9.]+mm" viewBox="0 0 /);
      expect(svg).not.toMatch(/<path|<use|<rect|<image|opacity=/);
      expect(svg.match(/<svg/g)).toHaveLength(1);
      expect(svg.match(/r="1.715"/g)?.length).toBe(svg.match(/<circle /g)?.length);
      expect(svg).toContain('<polygon ');
    }
    const guide = strFromU8(files['Passningsguide.html']);
    expect(guide).toContain('size:A4 landscape');
    expect(guide).toContain('width="286mm" height="194mm" viewBox="0 0 286 194"');
    expect(guide).toContain('x1="13" y1="172" x2="63" y2="172"');
    expect(guide).toContain('Stor-V-Mitt.svg');
    expect(guide).not.toContain('<script');
    expect(guide.match(/<circle /g)).toHaveLength(plan.dots.length);
  });

  it('tiles long words with registration marks and suppresses unsafe full-mat cuts', async () => {
    const files = unzipSync(await stencilZip(design('LOVE'.repeat(6), 'sport-filled')));
    expect(files['Helt-ord/Ord.svg']).toBeUndefined();
    const html = strFromU8(files['Passningsguide.html']);
    expect(html.match(/<section>/g)!.length).toBeGreaterThan(1);
    expect(html).toContain('passkorsen');
    expect(html).toContain('x1="24" y1="31" x2="28" y2="31"');
    expect(html).toContain('x1="258" y1="31" x2="262" y2="31"');
  });

  it('rejects unprintable geometry, unsupported text, budgets and collisions', async () => {
    const d = design('ABC', 'sport-filled');
    expect(stencilIssue(d)).toBeUndefined();
    for (const patch of [
      { word: 'A\nB' },
      { word: '<script>' },
      { word: 'Å' },
      { word: ' ' },
      { bend: -4 },
      { ss: 'SS6' },
      { factor: 1.1 },
      { widthOverride: 200 },
      { layout: 'cards' as const },
      { seam: { guide: [], offset: 0, start: 0, tilt: 0, reverse: false, anchor: 'left' as const } },
    ]) {
      const changed = { ...d, ...patch };
      expect(stencilIssue(changed)).toBeTruthy();
      await expect(stencilZip(changed)).rejects.toThrow();
    }
    await expect(stencilZip({ ...d, budget: 1 })).rejects.toThrow(/budget/);
    await expect(stencilZip({ ...d, pairs: [-50] })).rejects.toThrow();
  });
});
