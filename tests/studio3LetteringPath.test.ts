import { describe, it, expect } from 'vitest';
import {
  add,
  bounds,
  createProject,
  layerBase,
  matrixPoint,
  parseProject,
  type Layer,
} from '../app/studio3/project';
import { makeText } from '../app/studio3/lettering';
import { textGuide, bend, openingCheck } from '../app/studio3/lettering/path';
import { prepareNames } from '../app/studio3/production/nameList';
import { assemble, renderLayer } from '../app/studio3/scene';

const p = (x: number, y: number) => ({ x, y });
const arc = [p(0, 0), p(15, -4), p(50, -7), p(85, -4), p(100, 0)];
function place(layer: Layer) {
  return add(
    { ...createProject(), layers: [], garment: { model: 'boxy', size: 'XL', tone: '#444444', side: 'back' } },
    [{ ...layer, y: 280, material: 'vinyl' }],
  );
}
describe('text along an editable guide', () => {
  it('preserves the physical centreline and scale of curved, rotated and reversed strokes', async () => {
    const word = 'Monica Alexandersson';
    const flat = await makeText(word, 160);
    const bow = Array.from({ length: 49 }, (_, i) => p(-80 + (160 * i) / 48, -20 * Math.sin((Math.PI * i) / 48)));
    for (const rotation of [0, 72, -90])
      for (const reverse of [false, true]) {
        const source = layerBase('stroke', 'Båge', {
          x: 0,
          y: 310,
          width: 160,
          rotation,
          style: 'smooth',
          rings: [bow],
        });
        const line = renderLayer(source).rings[0].map((point) => matrixPoint(source, point));
        const g = textGuide(reverse ? [...line].reverse() : line);
        const guide = {
          points: g.points,
          rotation: g.rotation,
          anchor: { x: g.x, y: g.y, width: g.width, source },
        };
        const layer = await makeText(word, 160, 'archivo-black', 0, 'SS6', guide);
        const reference = bend(flat.rings!, g.points);
        const ref = bounds(reference.flat());
        expect(layer.width).toBeCloseTo(1.6 * ref.w, 6);
        const world = renderLayer(layer)
          .rings.flat()
          .map((pt) => matrixPoint(layer, pt));
        const near = world.filter((pt) => Math.hypot(pt.x - line[24].x, pt.y - line[24].y) < 4);
        expect(near.length).toBeGreaterThan(0);
        const expected = bounds(
          reference
            .flat()
            .map((pt) =>
              matrixPoint({ ...layer, x: g.x, y: g.y, rotation: g.rotation }, p((pt.x - 50) * 1.6, pt.y * 1.6)),
            ),
        );
        const actual = bounds(world);
        for (const k of ['x', 'y', 'w', 'h'] as const) expect(actual[k]).toBeCloseTo(expected[k], 5);
      }
  });
  it('maps vertical and reversed guides to their original centre and direction without stretching the letters', () => {
    const g = textGuide([p(73, 220), p(73, 220), p(73, 420)]);
    expect(g).toMatchObject({ x: 73, y: 320, rotation: 90, width: 200 });
    expect(textGuide([p(73, 420), p(73, 220)]).rotation).toBe(-90);
    const rect = [p(0, -5), p(100, -5), p(100, 5), p(0, 5)];
    const ring = bend([rect], g.points)[0];
    expect(Math.max(...ring.map((a) => a.x)) - Math.min(...ring.map((a) => a.x))).toBeCloseTo(100);
    expect(Math.max(...ring.map((a) => a.y)) - Math.min(...ring.map((a) => a.y))).toBeCloseTo(10);
    expect(openingCheck([rect, [p(10, 0), p(11, 1), p(12, 0), p(11, -1)]], 2.8)).toMatchObject({
      count: 1,
      tight: 1,
      smallest: 2,
    });
    expect(openingCheck([rect, [p(10, -11), p(11, -10), p(12, -11), p(11, -12)]], 2.8, [p(10, 2)]).absent).toBe(1);
  });
  it('restores the same editable guide and original word layout for scripts, Swedish and Arabic', async () => {
    const path = textGuide(arc).points;
    for (const [s, font] of [
      ['Habibi', 'pacifico'],
      ['Åsa', 'archivo-black'],
      ['حبيبي', 'tajawal-bold'],
    ]) {
      const l = await makeText(s, 132, font, 0, 'SS6', path);
      const opened = parseProject(JSON.stringify(place(l))).layers[0];
      expect(opened.textPath).toEqual(path);
      expect(opened.rings).toEqual((await makeText(s, 132, font, 0, 'SS6', opened.textPath)).rings);
      expect(opened.rings).not.toEqual((await makeText(s, 132, font)).rings);
      expect(assemble(place(l)).errors).toEqual([]);
    }
  });
  it('rejects folds, path corruption and simultaneous arcs', async () => {
    for (const line of [[p(0, 0)], [p(1, 1), p(1, 1)], [p(0, 0), p(65, 70), p(0, 75), p(50, 0)]])
      expect(() => textGuide(line)).toThrow();
    const guide = textGuide(arc).points;
    const p1 = place(await makeText('Linnea', 150, 'allura', 0, 'SS6', guide));
    for (const input of [
      [p(0, 0)],
      Array(400).fill(p(1, 3)),
      [{ x: '22', y: 0 }, p(40, 30)],
      [p(0, 0), p(Infinity, 0)],
    ]) {
      expect(() =>
        parseProject(JSON.stringify({ ...p1, layers: [{ ...p1.layers[0], textPath: input }] })),
      ).toThrow();
    }
    await expect(makeText('Li', 96, 'pacifico', 12, 'SS6', guide)).rejects.toThrow(/båge/);
    await expect(
      makeText('I', 96, 'archivo-black', 0, 'SS6', textGuide([p(0, 0), p(50, 55), p(100, 0)]).points),
    ).rejects.toThrow(/snäv|mjuk/);
  });
  it('preserves guide, material, orientation and source through 25 individually checked names', async () => {
    const path = textGuide(arc).points;
    const layer = await makeText('Habibi', 120, 'pacifico', 0, 'SS6', path);
    const project = place({ ...layer, rotation: 90 });
    const saved = JSON.stringify(project);
    const names = Array.from({ length: 25 }, (_, i) => 'Lisa ' + (i + 1));
    const rows = await prepareNames(project, 'l1', names, new AbortController().signal);
    expect(rows).toHaveLength(25);
    expect(rows.filter((r) => r.error).map((r) => r.error)).toEqual([]);
    const copy = rows[1].project!.layers[0];
    expect(copy).toMatchObject({
      text: 'Lisa 2',
      textPath: path,
      font: 'pacifico',
      material: 'vinyl',
      rotation: 90,
    });
    expect(copy.rings).toEqual((await makeText('Lisa 2', 120, 'pacifico', 0, 'SS6', path)).rings);
    expect(JSON.stringify(project)).toEqual(saved);
  });
});
