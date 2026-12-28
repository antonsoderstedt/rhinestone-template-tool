import './studio3FamilyPack';
import { expect, it } from 'vitest';
import { familyDesign, familyFaces, familyId, sportExtra } from '../app/studio3/alphabets/families';
import { alter, createProject, matrixPoint, parseProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { placeLetters, planLetters } from '../app/studio3/alphabets/build';
import { initialDesign, type LetterDesign } from '../app/studio3/alphabets/data';
import { letterEditIssue, letterTargets, moveLetter, previewLetter } from '../app/studio3/letterAdjust';

const sample: LetterDesign = {
  ...initialDesign,
  mode: 'own',
  ss: 'SS10',
  tracking: 5,
  word: 'A\u030A bb',
  glyphs: [...'Åb'].map((character) => ({
    character,
    points: [
      { x: 2, y: -3 },
      { x: 2, y: -9, channel: 1 },
    ],
  })),
};

async function example(options: Partial<LetterDesign> = {}) {
  const d = { ...sample, ...options };
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, await planLetters(d));
  return placed.project;
}

function stones(project: Project) {
  return assemble(project).entries[0].dots;
}

it('retains Queen and all Sport variants, including +5 mm and both colour channels', async () => {
  for (const { id } of familyFaces) {
    const d = familyDesign({ ...initialDesign, word: id === 'queen' ? 'Sulay' : 'LOVE' }, id);
    const p: Project = {
      ...createProject(),
      garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' },
      layers: [],
    };
    const { project } = await placeLetters(p, undefined, d, await planLetters(d));
    const [layer] = project.layers;
    const before = stones(project);
    const parts = await letterTargets(layer);
    const next = await moveLetter(project, layer.id, parts.length - 1, 0.5);
    const saved = next.layers[0].letterDesign!;
    expect(familyId(saved)).toBe(id);
    expect(sportExtra(saved)).toBe(id === 'queen' ? undefined : 5);
    expect(stones(next).map((s) => s.color)).toEqual(before.map((s) => s.color));
    expect(stones(next)[0].x).toBeCloseTo(before[0].x, 6);
    expect(stones(next).at(-1)!.x).toBeCloseTo(before.at(-1)!.x + 0.5, 6);
  }
});

it('keeps bent text editable and rechecks distances after changing a gap', async () => {
  const project = await example({ bend: 28 });
  const { id } = project.layers[0];
  const before = stones(project);
  const next = await moveLetter(project, id, 1, 0.5);
  expect(next.layers[0].letterDesign?.bend).toBe(28);
  expect(stones(next)[2].x).toBeCloseTo(before[2].x + 0.5);
  expect(stones(next)[2].y).not.toBeCloseTo(before[2].y, 6);
  for (const i of [0, 1, 4, 5]) expect(stones(next)[i].y).toBeCloseTo(before[i].y, 6);
  await expect(moveLetter(next, id, 1, 6)).rejects.toThrow(/tätt/);
});

it('moves only the selected occurrence, including either end, without losing colours or editability', async () => {
  for (const index of [0, 1, 2]) {
    const project = await example({ pairs: [0.5, -0.5] });
    const layer = project.layers[0];
    const before = stones(project);
    const parts = await letterTargets(layer);
    expect(parts.map((part) => part.character)).toEqual(['Å', 'b', 'b']);
    const next = parseProject(JSON.stringify(await moveLetter(project, layer.id, index, 1.2)));
    expect(next.layers[0].letterDesign?.word).toBe(sample.word);
    expect(layer.letterDesign?.pairs).toEqual([0.5, -0.5]);
    expect(stones(next)).toHaveLength(before.length);
    stones(next).forEach((stone, i) => {
      expect(stone.x).toBeCloseTo(before[i].x + (Math.floor(i / 2) === index ? 1.2 : 0), 6);
      expect(stone.y).toBeCloseTo(before[i].y, 6);
      expect(stone.color).toBe(before[i].color);
      expect(stone.d).toBe(before[i].d);
    });
    const saved = next.layers[0].letterDesign!;
    const reflow = await placeLetters(next, layer.id, saved, await planLetters(saved));
    expect(stones(reflow.project).map((s) => s.x)).toEqual(stones(next).map((s) => expect.closeTo(s.x, 6)));
  }
});

it('projects millimetres through rotation, resize, flipping and a linked mirror copy', async () => {
  const project = await example({ widthOverride: 56 });
  const { id } = project.layers[0];
  const scaled = alter(project, id, { x: -75, width: 61, rotation: 32, flip: true, pair: true });
  const layer = scaled.layers[0];
  const before = stones(scaled);
  const moved = await moveLetter(scaled, id, 0, 1);
  const to = matrixPoint(layer, { x: 1, y: 0 });
  expect(stones(moved)).toHaveLength(12);
  stones(moved).forEach(({ x, y }, i) => {
    expect(x - before[i].x).toBeCloseTo(i % 6 < 2 ? (to.x - layer.x) * (i < 6 ? 1 : -1) : 0, 6);
    expect(y - before[i].y).toBeCloseTo(i % 6 < 2 ? to.y - layer.y : 0, 6);
  });
  const saved = moved.layers[0].letterDesign!;
  const reflow = await placeLetters(moved, id, saved, await planLetters(saved));
  expect(stones(reflow.project).map((s) => s.x)).toEqual(stones(moved).map((s) => expect.closeTo(s.x, 6)));
});

it('extends the joining stroke while keeping the next and previous letters anchored', async () => {
  const project = await example({
    word: 'Åbb',
    kerning: { ss: 'SS10', tracking: 5, pairs: { Åb: 1.57 }, joins: { Åb: [{ x: 7, y: -3 }] } },
  });
  const layer = project.layers[0];
  const before = stones(project);
  const parts = await letterTargets(layer);
  expect(parts.map((part) => [part.start, part.end])).toEqual([
    [0, 2],
    [3, 5],
    [5, 7],
  ]);
  const moved = await moveLetter(project, layer.id, 1, 2);
  const after = stones(moved);
  const preview = await previewLetter(layer, 1, 2);
  expect(preview?.map((p) => matrixPoint(layer, p).x)).toEqual(after.map((s) => expect.closeTo(s.x, 6)));
  expect(after.map((s, i) => s.x - before[i].x)).toEqual(
    [0, 0, 1, 2, 2, 0, 0].map((n) => expect.closeTo(n, 5))
  );
});

it('rejects collisions, stale drawings, unsupported layers and unsafe targets', async () => {
  const project = await example();
  const layer = project.layers[0];
  const { id } = layer;
  await expect(moveLetter(project, id, 2, -5)).rejects.toThrow(/tätt/);
  await expect(moveLetter(project, id, 3, 1)).rejects.toThrow();
  await expect(moveLetter(project, id, 2, NaN)).rejects.toThrow();
  await expect(moveLetter(project, id, 1, 51)).rejects.toThrow();
  await expect(moveLetter(alter(project, id, { locked: true }), id, 1, 1)).rejects.toThrow(/ås upp/);
  await expect(moveLetter(alter(project, id, { hidden: true }), id, 1, 1)).rejects.toThrow();
  await expect(moveLetter(alter(project, id, { dots: layer.dots!.slice(1) }), id, 1, 1)).rejects.toThrow();
  expect(letterEditIssue({ ...layer, letterDesign: { ...sample, word: 'Å\nb' } })).toMatch(/rad/);
  expect(letterEditIssue({ ...layer, letterDesign: { ...sample, mode: 'warp' } })).toBeTruthy();
  expect(await moveLetter(project, id, 1, 0)).toBe(project);
});
