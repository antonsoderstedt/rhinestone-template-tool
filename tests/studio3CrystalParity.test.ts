import { expect, it, describe } from 'vitest';
import { originalFaces } from '../src/lib/rhinestone-engine/studio3/originals/catalog';
import { initialDesign } from '../app/studio3/alphabets/data';
import {
  editLetters,
  planLetters,
  placeLetters,
  minimumWordWidth,
  wordDots,
} from '../app/studio3/alphabets/build';
import { parseCommand, WidthChoice } from '../app/studio3/crystal/commands';
import { propose } from '../app/studio3/crystal/propose';
import {
  add,
  centered,
  createProject,
  layerBase,
  parseProject,
  shape,
  type Project,
} from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { assemble } from '../app/studio3/scene';
import { ground } from '../app/studio3/preview/ground';

function blank(model = 'jeans'): Project {
  const { garment } = createProject();
  return { ...createProject(), garment: { ...garment, model, size: 'XL', side: 'back' }, layers: [] };
}
async function run(p: Project, command: string, zone?: string) {
  const action = parseCommand(command);
  if (action.kind !== 'edit') throw Error(JSON.stringify(action));
  return propose({ p, id: p.layers[0]?.id ?? '', zone, scene: assemble(p) }, action.edit);
}
function reload(p: Project) {
  return parseProject(JSON.stringify(p));
}

describe('F01 · same alphabetical sources with and without Crystal', () => {
  it.each(originalFaces)('places $label with manual geometry and editable source', async (font) => {
    const p = blank('hoodie');
    for (const ss of ['SS6', 'SS8', 'SS10', 'SS12']) {
      const word = 'Habibi';
      const base = editLetters(initialDesign, { source: font.id, word, ss, color: '#f8ce77' });
      const raw = await planLetters(base);
      const minimum = minimumWordWidth(wordDots(raw, base));
      const width = Math.max(160, Math.ceil(minimum));
      const design = { ...base, widthOverride: width };
      const manual = await placeLetters(p, undefined, design, await planLetters(design));
      const proposal = await run(p, 'Skriv ”Habibi” med ' + font.label + ' i guld ' + width + ' mm ' + ss);
      expect(proposal.blocked).toBeUndefined();
      expect(proposal.note).toContain(font.label);
      expect(reload(proposal.p)).toEqual(reload(manual.project));
      expect(proposal.scene.dots).toEqual(assemble(manual.project).dots);
      expect(proposal.scene.entries[0].width).toBeCloseTo(width, 2);
    }
  });
  it('recognises plain names and retains the second colour on a varsity face', async () => {
    const q = await run(blank('hoodie'), 'Skriv Max med Läktare i guld SS6');
    expect(q.p.layers[0].letterDesign).toMatchObject({ source: 'original:varsity', word: 'Max' });
    const recolored = await run(reload(q.p), 'Gör texten hallonfärgad');
    expect(new Set(q.scene.dots.map((d) => d.color)).size).toBe(2);
    expect(recolored.scene.dots).toEqual(
      q.scene.dots.map((d) => (d.color === '#f8ce77' ? { ...d, color: '#d51b59' } : d)),
    );
  });
  it('resolves requests in either order, including overlapping family names', () => {
    expect(() => parseCommand('Skriv ”Habibi” i guld med Fabeltext 160 mm SS6')).toThrow(/alfabet/);
    for (const name of [
      'Blackletter',
      'GoldScript',
      'Black Ops One',
      'Svala Pro',
      'Svala 2',
      'Svala 2.0',
      'Svala Bold',
      'Svala extra bold',
      'Golden',
      'Guldrand',
    ]) {
      expect(() => parseCommand('Skriv ”Habibi” med ' + name + ' i guld 160 mm SS6')).toThrow(/alfabet/);
    }
    expect(parseCommand('Skriv ”Habibi” med Svala i guld med SS6')).toMatchObject({
      edit: { alphabet: 'original:script', color: '#f8ce77', ss: 'SS6' },
    });
    expect(parseCommand('Kan du ge det markerade hjärtat en röd nyans?')).toEqual({
      kind: 'edit',
      edit: { color: '#ce143f' },
    });
    expect(() => parseCommand('Skriv ”Habibi” med Svala eller Dagg')).toThrow(/alfabet/);
    expect(() => parseCommand('Skriv ”Habibi” med Svala eller Fabeltext')).toThrow(/alfabet/);
    expect(() => parseCommand('Skriv ”Habibi” med Small Line')).toThrow(/alfabet/);
    expect(parseCommand('Skriv ”Habibi” i guld med Svala 160 mm SS6')).toMatchObject({
      edit: { alphabet: 'original:script', color: '#f8ce77' },
    });
    expect(parseCommand('Skriv ”Habibi” med College Classic · Duo')).toMatchObject({
      kind: 'edit',
      edit: { lettering: 'Habibi' },
    });
    expect(parseCommand('Skriv ”Habibi” med Svala i plommonfärg 160 mm SS6')).toMatchObject({
      kind: 'swatch',
    });
  });
  it('preserves source through recolouring, dimensions and saves', async () => {
    const q = await run(blank('hoodie'), 'Skriv ”Habibi” med Svala i guld 160 mm SS6');
    expect(q.scene.dots).toHaveLength(121);
    const recolored = await run(reload(q.p), 'Gör texten hallonfärgad');
    expect(recolored.p.layers[0].letterDesign).toMatchObject({ source: 'original:script', color: '#d51b59' });
    const next = await run(reload(recolored.p), 'Byt till SS8 230 mm');
    expect(next.p.layers[0].letterDesign).toMatchObject({
      source: 'original:script',
      ss: 'SS8',
      widthOverride: 230,
    });
  });
  it('offers an explicit choice for unknown, unsupported and too narrow requests', async () => {
    const p = blank('hoodie');
    await expect(run(p, 'Skriv ”Habibi” med Fabeltext i guld')).rejects.toThrow(/alfabet/);
    await expect(run(p, 'Skriv ”Habibi” med Svala 10 mm')).rejects.toBeInstanceOf(WidthChoice);
    await expect(run(p, 'Skriv ”Habibi” med Svala SS16')).rejects.toThrow(/SS16/);
    await expect(run(p, 'Skriv ”AA” med mitt eget alfabet')).rejects.toThrow(/eget alfabet/);
  });
  it('uses the selected custom alphabet and its actual glyphs', async () => {
    const d = {
      ...initialDesign,
      mode: 'own' as const,
      word: 'A',
      glyphs: [
        {
          character: 'A',
          points: [
            { x: 0, y: 0 },
            { x: 4, y: 0 },
            { x: 2, y: -4 },
          ],
        },
      ],
    };
    const first = await placeLetters(blank('hoodie'), undefined, d, await planLetters(d));
    const second = await run(first.project, 'Skriv ”AA” med mitt eget alfabet');
    expect(reload(second.p).layers[1].letterDesign).toEqual({ ...d, word: 'AA' });
  });
});
describe('F03 · pocket centres and F14 · colours', () => {
  it('checks combined letter budgets when placing, pairing, editing and reopening for production', async () => {
    const p = blank();
    const text = 'Skriv ”Habibi” med Signatur på båda bakfickorna i guld 100 mm SS6 max ';
    const over = await run(p, text + '100');
    expect(over.blocked).toMatch(/stenbudgeten/);
    expect(productionPlan(reload(over.p)).errors.join()).toMatch(/stenbudgeten/);
    const ok = await run(p, text + '190');
    expect(ok.blocked).toBeUndefined();
    expect(ok.scene.dots).toHaveLength(190);
    expect(productionPlan(reload(ok.p)).errors).toEqual([]);
    const letter = ok.p.layers[0];
    const d = { ...letter.letterDesign!, budget: 100 };
    await expect(placeLetters(ok.p, letter.id, d, await planLetters(d))).rejects.toThrow(/stenbudgeten/);
    const single = await run(p, text.replace('båda bakfickorna', 'vänster bakficka') + '100');
    expect(single.scene.dots).toHaveLength(95);
    expect((await run(single.p, 'Gör ett spegelpar')).blocked).toMatch(/stenbudgeten/);
  });
  it.each([
    ['höger bakficka', 'pR'],
    ['vänster bakficka', 'pL'],
    ['högra bakfickan', 'pR'],
    ['vänstra bakfickan', 'pL'],
  ])('places letters at %s over a conflicting zone', async (target, key) => {
    const p = blank();
    const [, x, y] = ground(p.garment).zones[key];
    const text = 'Skriv ”Habibi” med Signatur på ' + target + ' i guld 100 mm SS6 max 100';
    const q = await run(p, text, key === 'pR' ? 'pL' : 'pR');
    expect(q.blocked).toBeUndefined();
    expect(q.p.layers[0]).toMatchObject({ x, y, pair: false });
    expect(q.note).toContain(key === 'pR' ? 'höger' : 'vänster');
    const d = q.p.layers[0].letterDesign!;
    const manual = await placeLetters(p, undefined, d, await planLetters(d), key);
    expect(assemble(reload(manual.project)).dots).toEqual(q.scene.dots);
    const wide = await run(p, text.replace('100 mm', '134 mm'));
    expect(wide.blocked).toMatch(/fick/);
  });
  for (const zone of [undefined, 'pL', 'pR'])
    it.each(['båda fickorna', 'båda bakfickorna'])(
      'uses ' + (zone ?? 'automatic') + ' for %s',
      async (target) => {
        const p = blank();
        const { zones } = ground(p.garment);
        const [, x, y] = zones[zone ?? 'pL'];
        const shapeLayer = layerBase('shape', 'Hjärta', {
          x,
          y,
          width: 60,
          rings: centered([shape('heart')], 60).rings,
          ss: 'SS10',
          color: '#f8ce77',
          pair: true,
        });
        const manual = add(p, [shapeLayer]);
        const first = await run(
          p,
          'Lägg till ett hjärta på ' + target + ', 60 mm brett med SS10 i guld',
          zone,
        );
        const single = await run(p, 'Lägg till ett hjärta, 60 mm brett med SS10 i guld', zone);
        const double = await run(single.p, 'Gör ett spegelpar', zone);
        for (const q of [first, double]) {
          expect(q.blocked).toBeUndefined();
          expect(q.note).toContain('2 motiv');
          expect(q.note).toContain('bakfickorna');
          expect(q.scene.dots).toHaveLength(82);
          expect(assemble(reload(q.p)).dots).toEqual(assemble(reload(manual)).dots);
          const recolored = await run(q.p, 'Gör samma nyans som ett hallon på båda hjärtana');
          expect(recolored.scene.dots).toEqual(q.scene.dots.map((d) => ({ ...d, color: '#d51b59' })));
          const adjusted = await run(q.p, 'Gör den rosa, byt till SS6 och flytta 5 mm upp');
          expect(adjusted.scene.dots).toHaveLength(112);
          expect(adjusted.scene.dots).toEqual(
            assemble(add(p, [{ ...shapeLayer, ss: 'SS6', color: '#ff9ed4', y: y - 5 }])).dots,
          );
        }
      },
    );
  it('rejects the wrong side, warns outside the pocket and clarifies uncertain values', async () => {
    const p = blank();
    await expect(run(p, 'Lägg till ett hjärta på båda framfickorna')).rejects.toThrow(/framsidan/);
    const q = await run(p, 'Lägg till ett hjärta på båda fickorna 160 mm');
    expect(q.blocked).toMatch(/fickorna/);
    expect(parseCommand('Kan du lyfta upp ordet en liten bit?')).toEqual({
      kind: 'distance',
      direction: 'upp',
    });
    expect(parseCommand('Flytta den en liten bit åt höger')).toEqual({
      kind: 'distance',
      direction: 'höger',
    });
    expect(parseCommand('Gör samma nyans som ett plommon')).toEqual({ kind: 'swatch' });
  });
});
