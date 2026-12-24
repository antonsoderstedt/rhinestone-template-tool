import { describe, expect, it } from 'vitest';
import { exportTrial } from '../app/studio3/export';
import { add, createProject, layerBase, type Layer, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { vinylConflicts } from '../src/lib/rhinestone-engine/studio3/vinyl';

const box = (x: number, y: number, w = 40, h = w) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const a = { owner: 'l1', color: '#abcdef', rings: [box(0, 0)] };
const b = { ...a, owner: 'l2' };
const square = (opts: Partial<Layer> = {}) =>
  layerBase('shape', 'Kvadrat', {
    material: 'vinyl',
    rings: [box(0, 0)],
    y: 230,
    width: 70,
    ...opts,
  });
function project(...layers: Layer[]): Project {
  return add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers,
  );
}

describe('vinyl sheet preflight', () => {
  it('detects coincident cuts, crossings without interior vertices, and complete containment', () => {
    for (const ring of [box(0, 0).reverse(), box(12, -3, 10, 50), box(4, 4, 8)]) {
      expect(vinylConflicts([a, { ...b, rings: [ring] }])).toEqual(new Set(['l1', 'l2']));
    }
  });
  it('detects a partially shared edge, and leaves a point contact or a real gap alone', () => {
    expect(vinylConflicts([a, { ...b, rings: [box(40, 7, 10)] }]).size).toBe(2);
    expect(vinylConflicts([a, { ...b, rings: [box(40, 40)] }]).size).toBe(0);
    expect(vinylConflicts([a, { ...b, rings: [box(40.001, 7, 10)] }]).size).toBe(0);
    const diamond = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
    ];
    const adjacent = [
      { x: 8, y: 8 },
      { x: 2, y: 2 },
      { x: 2, y: 8 },
    ];
    expect(
      vinylConflicts([
        { ...a, rings: [diamond] },
        { ...b, rings: [adjacent] },
      ]).size,
    ).toBe(2);
  });
  it('uses even-odd fill for counters, including holes with an island and reversed contours', () => {
    const o = { ...a, rings: [box(0, 0), box(5, 5, 30), box(15, 15, 10).reverse()] };
    expect(vinylConflicts([o, { ...b, rings: [box(8, 7, 4)] }]).size).toBe(0);
    expect(vinylConflicts([o, { ...b, rings: [box(18, 17, 4)] }]).size).toBe(2);
    expect(vinylConflicts([o, { ...b, rings: [box(5, 5, 30).reverse()] }]).size).toBe(2);
  });
  it('checks every participating layer on its own colour sheet, without mutating the outlines', () => {
    const pieces = [a, { ...b, color: '#ABCDEF' }, { ...b, owner: 'l3' }, { ...b, owner: 'l4', color: '#123456' }];
    const original = JSON.stringify(pieces);
    expect(vinylConflicts(pieces)).toEqual(new Set(['l1', 'l2', 'l3']));
    expect(JSON.stringify(pieces)).toBe(original);
    expect(vinylConflicts([a, pieces[3]])).toEqual(new Set());
  });
});

describe('Studio 3 vinyl preflight on the actual transformed artwork', () => {
  it('blocks duplicate paths in a single layer mirror and a rotated two-layer stack', () => {
    const mirrored = project(square({ pair: true, flip: true }));
    expect(assemble(mirrored).issueIds).toEqual(new Set(['l1']));
    expect(() => exportTrial(mirrored)).toThrow(/vinyl/i);
    const rotated = project(square({ rotation: 35 }), square({ rotation: 35, flip: true }));
    expect(assemble(rotated).issueIds).toEqual(new Set(['l1', 'l2']));
    expect(() => exportTrial(rotated)).toThrow(/vinyl/i);
  });
  it('allows a smaller piece in a letter counter and independent sheets or sides', () => {
    const letter = square({ kind: 'text', text: 'O', font: 'archivo-black', rings: [box(0, 0), box(10, 10, 20)] });
    const p = project(
      letter,
      square({ width: 20 }),
      square({ color: '#fa535e' }),
      square({ side: 'front' }),
      square({ hidden: true }),
    );
    expect(assemble(p).errors).toEqual([]);
    expect(exportTrial(p).filter((f) => f.name.includes('vinyl/'))).toHaveLength(3);
    expect(
      exportTrial(project(square({ pair: true, x: -50 }))).filter((f) => f.name.includes('vinyl/')),
    ).toHaveLength(1);
  });
});
