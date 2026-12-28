import { describe, expect, it } from 'vitest';
import { defaultTextSpacing, makeText } from '../app/studio3/lettering';
import { textGuide } from '../app/studio3/lettering/path';
import { add, bounds, createProject, parseProject, type Layer } from '../app/studio3/project';
import { parseCommand } from '../app/studio3/crystal/commands';
import { propose } from '../app/studio3/crystal/propose';
import { assemble, toStoneLayer } from '../app/studio3/scene';
import { prepareNames } from '../app/studio3/production/nameList';
import { makeLayout } from '../app/studio3/parts/data';
import { proposeParts } from '../app/studio3/parts/design';

function placed(l: Layer) {
  return add(
    { ...createProject(), layers: [], garment: { model: 'boxy', size: 'XL', tone: '#444444', side: 'back' } },
    [{ ...l, y: 280 }]
  );
}

describe('Ordinary lettering · editable tracking', () => {
  it.each([
    ['archivo-black', 2],
    ['pacifico', 0],
    ['greatvibes', 0],
    ['allura', 0],
  ] as const)(
    'keeps previous defaults and changes the contours at fixed width in %s',
    async (font, spacing) => {
      expect(defaultTextSpacing(font)).toBe(spacing);
      const original = await makeText('Lina', 140, font, 12);
      const legacy = { ...original };
      delete legacy.tracking;
      expect(parseProject(JSON.stringify(placed(legacy))).layers[0].tracking).toBeUndefined();
      const explicit = await makeText('Lina', 140, font, 12, 'SS6', undefined, spacing);
      expect(explicit.rings).toEqual(original.rings);
      const open = await makeText('Lina', 140, font, 12, 'SS6', undefined, 7.5);
      expect(open.rings).not.toEqual(original.rings);
      expect(bounds(open.rings!.flat()).w).toBeCloseTo(140, 4);
      const saved = parseProject(JSON.stringify(placed(open))).layers[0];
      expect(saved.tracking).toBe(7.5);
      expect((await makeText('Lina', 140, font, 12, 'SS6', undefined, saved.tracking)).rings).toEqual(
        open.rings
      );
    }
  );
  it('retains the guide, supports negative spacing, and clears metadata after conversion to dots', async () => {
    expect(defaultTextSpacing('local:my-font')).toBe(0);
    const guide = textGuide([
      { x: 0, y: 0 },
      { x: 50, y: -5 },
      { x: 100, y: 0 },
    ]).points;
    const l = await makeText('Anna', 135, 'archivo-black', 0, 'SS6', guide, -1);
    expect(l.textPath).toEqual(guide);
    expect(l.tracking).toBe(-1);
    expect(l.rings).not.toEqual((await makeText('Anna', 135, 'archivo-black', 0, 'SS6', guide)).rings);
    const dots = toStoneLayer(assemble(placed(l)).entries[0]);
    expect(dots.tracking).toBeUndefined();
    expect(parseProject(JSON.stringify(placed(dots))).layers[0].kind).toBe('dots');
  });
  it('protects Arabic joins and rejects out-of-range or invalid saved values', async () => {
    const arabic = await makeText('حبيبي', 135);
    expect(arabic.tracking).toBeUndefined();
    await expect(makeText('حبيبي', 135, 'tajawal-bold', 0, 'SS6', undefined, 7)).rejects.toThrow(/arabisk/i);
    expect(() => parseProject(JSON.stringify(placed({ ...arabic, tracking: 1 })))).toThrow();
    const latin = await makeText('Ava', 135);
    for (const invalid of [-5, 30.1, Infinity, NaN]) {
      await expect(makeText('Ava', 135, 'archivo-black', 0, 'SS6', undefined, invalid)).rejects.toThrow(
        /avstånd/i
      );
      expect(() => parseProject(JSON.stringify(placed({ ...latin, tracking: invalid })))).toThrow();
    }
  });
  it('regenerates ordinary lettering with the same tracking for name lists and fitted labels', async () => {
    const p = placed({
      ...(await makeText('Ella', 132, 'archivo-black', 0, 'SS6', undefined, 4)),
      material: 'vinyl',
    });
    const [next] = await prepareNames(p, p.layers[0].id, ['Lina'], new AbortController().signal);
    expect(next.error).toBeUndefined();
    const copy = next.project!.layers[0];
    expect(copy.tracking).toBe(4);
    expect(copy.rings).toEqual((await makeText('Lina', 132, 'archivo-black', 0, 'SS6', undefined, 4)).rings);
    const layout = makeLayout(p.garment);
    const fitted = await proposeParts(
      { ...p, layers: [{ ...p.layers[0], neckLabel: true }] },
      layout,
      'label',
      'Max'
    );
    const label = fitted.layers[0];
    expect(label.tracking).toBe(4);
    expect(label.rings).toEqual(
      (await makeText('Max', label.width, label.font, 0, label.ss, undefined, 4)).rings
    );
  });
  it('uses the same setting when editing a selected vinyl word in Crystal and never rotates the layer', async () => {
    const p = placed({ ...(await makeText('Ella', 140)), material: 'vinyl', rotation: 5 });
    const cmd = parseCommand('Öka bokstavsavståndet med 3 mm och böj texten 15 grader');
    if (cmd.kind !== 'edit') throw Error(JSON.stringify(cmd));
    const result = await propose({ p, id: p.layers[0].id, scene: assemble(p) }, cmd.edit);
    const l = result.p.layers[0];
    expect(l).toMatchObject({ curve: 15, tracking: 5, material: 'vinyl', rotation: 5 });
    expect(l.rings).toEqual((await makeText('Ella', 140, 'archivo-black', 15, 'SS6', undefined, 5)).rings);
    expect(p.layers[0].curve).toBe(0);
  });
});
