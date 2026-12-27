import { expect, it } from 'vitest';
import { assemble } from '../app/studio3/scene';
import { parseProject } from '../app/studio3/project';
import { legacyCopy, type Projection } from '../app/studio3/profile/legacy';
it('preserves a 30 mm vertical spacing even with cos(90°) floating point residue', () => {
  const dots = [
    { x: 0.7, y: 120 },
    { x: 0.7 + 30 * Math.cos(Math.PI / 2), y: 150 },
  ].map((p) => ({ ...p, ss: 'SS6', d: 2.39, color: '#ececea' }));
  const copy = legacyCopy({
    ...projection,
    model: 'boxy',
    size: 'XL',
    side: 'back',
    layers: [{ ...one, dots }],
  });
  const placed = assemble(parseProject(JSON.stringify(copy))).dots;
  expect(placed[1].y - placed[0].y).toBeCloseTo(30, 9);
});
const one = {
  name: 'Hjärta',
  group: 'a',
  hidden: false,
  locked: true,
  side: 'back' as const,
  dots: [
    { x: -98, y: 169, ss: 'SS6', d: 2.39, color: '#c8405f' },
    { x: -91, y: 173, ss: 'SS10', d: 3.45, color: '#cceeff' },
  ],
};
const projection: Projection = {
  model: 'jeans',
  tone: '#2b2b3c',
  size: 'M',
  side: 'front',
  name: 'Äldre',
  layers: [one, { ...one, hidden: true }, { ...one, side: 'front', locked: false }],
};
it('keeps same-size Studio 2 text editable while preserving calibrated original holes', () => {
  const original = { ...one, dots: one.dots.map(dot => ({ ...dot, d: 2.39, ss: 'SS6' })) };
  const legacyText = { source: 'studio:studio-block', word: 'Åsa', bend: 20 };
  const convert = (source: string) => parseProject(JSON.stringify(legacyCopy({
    ...projection, layers: [{ ...original, legacyText: { ...legacyText, source } }],
  }))).layers[0];
  const copy = convert(legacyText.source);
  expect(copy.letterDesign).toMatchObject({ ...legacyText, widthOverride: copy.width });
  const unknown = convert('studio:unknown');
  expect(unknown.letterDesign).toBeUndefined();
  expect(unknown.dots).toEqual(copy.dots);
  expect(copy.dots?.[0].d).toBe(2.39);
});
it('converts an independent two-sided copy with the same physical locations, diameters and layer links', () => {
  const backup = JSON.stringify(projection);
  const p = parseProject(JSON.stringify(legacyCopy(projection)));
  expect(p.layers).toHaveLength(3);
  expect(p.layers[0].group).toBe(p.layers[1].group);
  expect(p.layers[0].group).not.toBe(p.layers[2].group);
  expect(p.layers[0].locked).toBe(true);
  expect(p.layers[1].hidden).toBe(true);
  for (const side of ['front', 'back'] as const) {
    const scene = assemble({ ...p, garment: { ...p.garment, side } });
    expect(scene.dots).toHaveLength(2);
    for (const [i, d] of scene.dots.entries()) {
      expect(d.x).toBeCloseTo(one.dots[i].x, 7);
      expect(d.y).toBeCloseTo(one.dots[i].y, 7);
      expect(d.d).toBe(one.dots[i].d);
      expect(d.color).toBe(one.dots[i].color);
    }
  }
  expect(JSON.stringify(projection)).toBe(backup);
});
it('does not silently thin, discard empty layers or invent a model', () => {
  expect(() => legacyCopy({ ...projection, model: 'saknas' })).toThrow();
  expect(() => legacyCopy({ ...projection, layers: [{ ...one, dots: [] }] })).toThrow();
  expect(() =>
    legacyCopy({ ...projection, layers: [{ ...one, dots: Array(40001).fill(one.dots[0]) }] })
  ).toThrow();
});
