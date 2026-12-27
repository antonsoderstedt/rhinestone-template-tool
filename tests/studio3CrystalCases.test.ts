import { it, expect } from 'vitest';
import {
  commit,
  createProject,
  historyOf,
  past,
  holes,
  layerBase,
  parseProject,
  shape,
} from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { propose } from '../app/studio3/crystal/propose';
import { parseCommand } from '../app/studio3/crystal/commands';
import { findGuide } from '../app/studio3/crystal/help';

it('15 preserves apostrophes in quoted names and masks commands inside the name', () => {
  for (const word of ["”O'Connor”", '"O\'Connor"', "«O'Connor»", "“O'Connor”"]) {
    expect(parseCommand('Skriv ' + word + ' i guld')).toMatchObject({
      edit: { lettering: "O'Connor", color: '#f8ce77' },
    });
  }
  expect(parseCommand("Skriv 'Rose'")).toMatchObject({ edit: { lettering: 'Rose' } });
});
it('40 budgets an entire edited mirror pair in the proposed state', async () => {
  for (const pair of [true, false]) {
    const p = createProject();
    p.layers[0].pair = !pair;
    const r = await propose({ p, scene: assemble(p), id: 'l1' }, { budget: 101, pair });
    expect(r.scene.entries[0].dots.length).toBe(pair ? 100 : 101);
    expect(r.blocked).toBeFalsy();
  }
});

it('answers common workflow questions without interpreting them as changes', () => {
  for (const [question, destination] of [
    ['Hur behåller jag ögonen i bilden?', 'reference'],
    ['Kan jag blanda två bilder?', 'reference'],
    ['Hur gör jag min egen stil?', 'inspiration'],
    ['Hur skapar jag en kollektion?', 'review'],
    ['Hur får jag text längs ett byxben?', 'lettering'],
    ['Var kan jag matcha typsnitt från foto?', 'lettering'],
    ['Hur undviker jag sömmar?', 'fabric'],
    ['Hur flyttar jag till en annan dator?', 'projects'],
  ]) {
    expect(findGuide(question)?.tool).toBe(destination);
  }
  expect(findGuide('Skriv ”Ögon”')).toBeUndefined();
});
it('33–34 changes the motif decoration while flip and pairing stay independent and a locked layer stays intact', async () => {
  const p = createProject();
  p.layers[0].recipe!.decoration = 'stars';
  p.layers[1].locked = true;
  const ctx = { p, scene: assemble(p), id: 'l1' };
  const parsed = parseCommand('Byt stjärnor mot hjärtan');
  expect(parsed).toMatchObject({ kind: 'edit', edit: { decor: 'hearts' } });
  if (parsed.kind !== 'edit') throw Error();
  const result = await propose(ctx, parsed.edit);
  expect(result.p.layers[0].recipe!.decoration).toBe('hearts');
  expect(result.p.layers[1]).toBe(p.layers[1]);
  const reversed = await propose(ctx, { flip: true }),
    single = await propose(ctx, { pair: false });
  expect(reversed.p.layers[0]).toMatchObject({ flip: true, pair: true });
  expect(single.p.layers[0]).toMatchObject({ flip: false, pair: false });
  expect(p.layers[0].recipe!.decoration).toBe('stars');
});
it('35 directional and radial fades are different, repeatable and valid', async () => {
  const p = createProject();
  p.layers = [
    layerBase('shape', 'Yta', {
      id: 'l1',
      rings: [shape('round')],
      x: -105,
      y: 180,
      width: 89,
      style: 'hex',
    }),
  ];
  const ctx = { p, id: 'l1', scene: assemble(p) };
  const result = await Promise.all(
    ['fadeUp', 'fadeDown', 'fadeRadial'].map((style) => propose(ctx, { style }))
  );
  for (const q of result) {
    expect(q.blocked).toBeFalsy();
    expect(q.scene.dots.length).toBeGreaterThan(20);
    expect(assemble(parseProject(JSON.stringify(q.p))).dots).toEqual(q.scene.dots);
  }
  const mean = result.map((q) => q.scene.dots.reduce((s, d) => s + d.y, 0) / q.scene.dots.length);
  expect(Math.abs(mean[0] - mean[1])).toBeGreaterThan(5);
  expect(Math.abs(mean[2] - 180)).toBeLessThan(4);
});
it('36 removes only actual isolated stones and undo restores the unmodified pair', async () => {
  const p = createProject();
  const dots = [-12, -8, -4, 15].map((x) => ({ x, y: 0, color: '#f8ce77', d: holes.SS6, ss: 'SS6' }));
  p.layers = [layerBase('dots', 'Förlaga', { id: 'l1', dots, pair: true, width: 30, x: -105, y: 180 })];
  const scene = assemble(p);
  expect(parseCommand('Rensa ströstenar')).toMatchObject({ edit: { isolated: true } });
  const q = await propose({ p, scene, id: 'l1' }, { isolated: true });
  expect(q.blocked).toBeFalsy();
  expect(q.scene.dots).toHaveLength(6);
  for (const dot of q.scene.dots)
    expect(scene.dots.some((o) => Math.hypot(o.x - dot.x, o.y - dot.y) < 0.001)).toBe(true);
  expect(past(commit(historyOf(p), q.p)).present).toEqual(p);
});
