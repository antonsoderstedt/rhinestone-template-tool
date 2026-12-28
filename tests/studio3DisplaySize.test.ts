import { expect, it } from 'vitest';
import {
  originalGlyphs,
  originalSizes,
  originalFaces,
  kitCharacters,
} from '../src/lib/rhinestone-engine/studio3/originals';
import { initialDesign } from '../app/studio3/alphabets/data';
import { editLetters, planLetters, placeLetters } from '../app/studio3/alphabets/build';
import { readKit, kitFiles } from '../app/studio3/alphabets/kit';
import { createProject, parseProject } from '../app/studio3/project';
import { openDiameter } from '../app/studio3/alphabets/openDiameter';
import { dotBounds } from '../app/studio3/scene';

it('estimates clear space inside the word box without counting space outside it', () => {
  const box = { x: 0, y: 0, w: 10, h: 10 };
  expect(openDiameter([{ x: 0, y: 0, d: 10 }], box)).toBeLessThan(2);
  expect(
    openDiameter(
      [
        { x: -4, y: 0, d: 2 },
        { x: 4, y: 0, d: 2 },
      ],
      box,
    ),
  ).toBeGreaterThanOrEqual(6);
  expect(openDiameter([], { ...box, h: 0 })).toBe(0);
});

it('redraws 80 large letters per face at fixed pitch, protecting every old anchor and colour', () => {
  for (const face of originalFaces)
    for (const ss of originalSizes) {
      const base = originalGlyphs(face.id, ss, kitCharacters);
      const larger = originalGlyphs(face.id, ss, kitCharacters, 1, true);
      expect(larger.length).toBe(80);
      let extra = 0;
      for (const [i, g] of base.entries()) {
        const points = larger[i].points;
        extra += points.length - g.points.length;
        if (
          !g.points.every(
            (p, k) => points[k].x === p.x * 2 && points[k].y === p.y * 2 && points[k].channel === p.channel,
          )
        )
          throw Error(face.label + ' ' + g.character);
      }
      expect(extra).toBeGreaterThan(300);
    }
}, 20000);

it('keeps the material diameter, editable large setting and kit when re-opening', async () => {
  for (const face of originalFaces) {
    const normal = editLetters(initialDesign, { source: face.id, word: 'Åsa', ss: 'SS10' });
    const taller = editLetters(normal, { large: true });
    const a = await planLetters(normal),
      b = await planLetters(taller);
    if (a.kind !== 'cards' || b.kind !== 'cards') throw Error();
    expect(dotBounds(b.dots).h).toBeGreaterThan(dotBounds(a.dots).h * 1.7);
    expect(b.dots.length).toBeGreaterThan(a.dots.length);
    expect([...new Set(b.dots.map((d) => d.d))]).toEqual([a.dots[0].d]);
    const pack = kitFiles(face.id, 'SS10', taller, 1, undefined, true);
    const saved = readKit(pack.find((f) => f.name === 'alfabet.studio3.json')!.data);
    expect(saved.settings.large).toBe(true);
    expect(editLetters(taller, { source: 'font:small-line-font' }).large).toBeUndefined();
    if (face.label === 'Signatur') {
      const project = await placeLetters({ ...createProject(), layers: [] }, undefined, taller, b);
      const copy = parseProject(JSON.stringify(project.project));
      expect(copy.layers[0].letterDesign?.large).toBe(true);
    }
  }
}, 20000);
