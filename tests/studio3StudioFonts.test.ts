import { expect, it, vi } from 'vitest';
import { createProject, alter, parseProject, type Project } from '../app/studio3/project';
import { assemble, dotBounds } from '../app/studio3/scene';
import { productionPlan } from '../app/studio3/export';
import { initialDesign, sources } from '../app/studio3/alphabets/data';
import { planLetters, placeLetters, wordDots } from '../app/studio3/alphabets/build';
import { seamProposal } from '../app/studio3/alphabets/wordModel';
import { parseCommand } from '../app/studio3/crystal/commands';
import { prepareNames } from '../app/studio3/production/nameList';

const blank: Project = {
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', tone: '#343434', side: 'back' },
  layers: [],
};
const settings = { ...initialDesign, word: 'ABC', source: 'studio:studio-block' };
it.each(['block', 'mix', 'bold'])('reports only real case substitutions in Swedish Studio %s', async (id) => {
  const source = 'studio:studio-' + id;
  const lower = await planLetters({ ...settings, source, word: 'a\u030aäöå' });
  const upper = await planLetters({ ...settings, source, word: 'ÅÄÖÅ' });
  if (lower.kind !== 'cards' || upper.kind !== 'cards') throw Error('Expected letters');
  expect(lower.uppercase).toEqual(id === 'block' ? ['å', 'ä', 'ö'] : []);
  expect(upper.uppercase).toEqual([]);
  expect(lower.cards.map((c) => c.character).join('')).toBe('åäöå');
  if (id === 'block') expect(lower.dots).toEqual(upper.dots);
  else expect(lower.dots).not.toEqual(upper.dots);
});

it('opens the workshop by name and retains the complete Studio 2 lists', () => {
  for (const phrase of ['var hittar jag mina rhinestone typsnitt?', 'Visa schablonerna', 'Stencils'])
    expect(parseCommand(phrase)).toEqual({ kind: 'open', tool: 'alphabets' });
  expect(sources.filter((f) => f.id.startsWith('studio:stencil'))).toHaveLength(33);
  expect(sources.filter((f) => f.id.startsWith('studio:'))).toHaveLength(46);
  expect(new Set(sources.map((f) => f.id)).size).toBe(sources.length);
});
it.each(['block', 'mix', 'bold'])(
  'renders and enlarges Swedish letters from the built-in Studio %s without the pack',
  async (id) => {
    const design = { ...settings, source: 'studio:studio-' + id, word: 'ÅÄÖ' };
    const original = await planLetters(design);
    const larger = await planLetters({ ...design, factor: 2 });
    const a = wordDots(original, design),
      b = wordDots(larger, design);
    expect(a.length).toBeGreaterThan(12);
    expect(b).toHaveLength(a.length);
    expect(dotBounds(b).h - a[0].d).toBeCloseTo(2 * (dotBounds(a).h - a[0].d), 5);
    expect(dotBounds(b).w).toBeGreaterThan(dotBounds(a).w);
    expect(a[0].d).toBe(b[0].d);
  },
);
it('keeps letter width and complete holes, rejecting names too tight for the template', async () => {
  const next = await placeLetters(blank, undefined, settings, await planLetters(settings));
  const saved = parseProject(JSON.stringify(next.project));
  const layer = saved.layers[0];
  expect(productionPlan(alter(saved, layer.id, { limit: 1 })).files).toHaveLength(0);
  const red = alter(saved, next.id, { color: '#ef1122' });
  expect(red.layers[0].letterDesign?.color).toBe('#ef1122');
  const names = await prepareNames(red, next.id, ['AB', 'ABCDEF'], new AbortController().signal);
  expect(names[0].error).toBeUndefined();
  expect(names[0].project?.layers[0].width).toBeCloseTo(layer.width, 5);
  expect(names[0].project?.layers[0].dots?.every((d) => d.color === '#ef1122')).toBe(true);
  expect(names[1].error).toBeTruthy();
  expect(names[1].project).toBeUndefined();
  expect(layer.letterDesign).toEqual(settings);
});
it('keeps a saved V-seam at the same position through the name list', async () => {
  const plan = await planLetters(settings);
  if (plan.kind !== 'cards') throw Error();
  const seam = {
    guide: [
      { x: -50, y: 0 },
      { x: 0, y: 12 },
      { x: 50, y: 0 },
    ],
    reverse: false,
    start: 0,
    anchor: 'middle' as const,
    tilt: 100,
    offset: 0,
  };
  const next = seamProposal(
    { p: blank, id: '', design: settings, parts: plan.parts, dots: plan.dots },
    seam,
    { x: 0, y: 255 },
  );
  const [copy] = await prepareNames(next.p, next.id, ['ABC'], new AbortController().signal);
  expect(copy.error).toBeUndefined();
  expect(copy.project?.layers[0].letterDesign?.seam).toBeDefined();
  const before = assemble(next.p).dots;
  const after = assemble(copy.project!).dots;
  const scaled = alter(next.p, next.id, { width: next.p.layers[0].width * 1.3, rotation: 12, flip: true });
  const batch = await prepareNames(scaled, next.id, ['ABC', 'AB'], new AbortController().signal);
  expect(batch.map((row) => row.error)).toEqual([undefined, undefined]);
  const scaledDots = assemble(scaled).dots;
  const copied = assemble(batch[0].project!).dots;
  expect(copied).toHaveLength(scaledDots.length);
  copied.forEach((pt, i) => {
    expect(pt.x).toBeCloseTo(scaledDots[i].x, 6);
    expect(pt.y).toBeCloseTo(scaledDots[i].y, 6);
    expect(pt.d).toBe(scaledDots[i].d);
  });
  const shorter = batch[1].project!.layers[0];
  expect(shorter.width).toBeGreaterThan(dotBounds(shorter.dots!).w);
  expect(after).toHaveLength(before.length);
  after.forEach((pt, i) => {
    expect(pt.x).toBeCloseTo(before[i].x, 6);
    expect(pt.y).toBeCloseTo(before[i].y, 6);
  });
});
it('preserves primary and accent channels even when the first stone is an accent', async () => {
  const g = { A: btoa(String.fromCharCode(0, 0, 0, 0, 1, 160, 0, 0, 0, 0, 0, 0, 160, 0, 0)) };
  const repeated = { A: g.A, Å: g.A, Ä: g.A, O: g.A, Ö: g.A, a: g.A, å: g.A, ä: g.A, o: g.A, ö: g.A };
  vi.stubGlobal('fetch', async () =>
    Response.json({
      stoneFonts: {
        'stencil-29': { name: 'Example', g },
        'otf-cheer-block': { name: 'Cheer', g: { ...repeated, E: g.A, é: g.A, ø: g.A } },
      },
    }),
  );
  try {
    for (const word of ['ÅÄÖ', 'åäö']) {
      const settingsSv = { ...settings, source: 'studio:otf-cheer-block', word };
      const result = await planLetters(settingsSv);
      expect(wordDots(result, settingsSv)).toHaveLength(9 + 6 + 2 + 2);
      if (result.kind !== 'cards') throw Error('Expected letters');
      expect(result.uppercase).toEqual(word === 'åäö' ? ['å', 'ä', 'ö'] : []);
    }
    for (const word of ['é', 'ø']) {
      await expect(planLetters({ ...settings, source: 'studio:otf-cheer-block', word })).rejects.toThrow(
        'Alfabetet saknar ' + word,
      );
    }
    const design = { ...settings, source: 'studio:stencil-29', word: 'AAA', color: '#ffffff' };
    const next = await placeLetters(blank, undefined, design, await planLetters(design));
    const layer = parseProject(JSON.stringify(next.project)).layers[0];
    expect(layer.color).toBe(design.color);
    expect(new Set(layer.dots?.map((d) => d.color)).size).toBe(2);
    const again = await placeLetters(
      next.project,
      next.id,
      layer.letterDesign!,
      await planLetters(layer.letterDesign!),
    );
    expect(again.project.layers[0].dots).toEqual(layer.dots);
  } finally {
    vi.unstubAllGlobals();
  }
});
