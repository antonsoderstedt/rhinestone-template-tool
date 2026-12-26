import { describe, expect, it } from 'vitest';
import {
  add,
  alter,
  createProject,
  layerBase,
  parseProject,
  shape,
  type Layer,
} from '../app/studio3/project';
import { arrange, groupMembers, sizeShape } from '../app/studio3/layout/arrange';
import { assemble } from '../app/studio3/scene';

const make = (...layers: Layer[]) =>
  add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers
  );
const square = (x: number, width = 60, o: Partial<Layer> = {}) =>
  layerBase('shape', 'Kvadrat', { x, y: 250, rings: [shape('square')], width, material: 'vinyl', ...o });
const ids = ['l2', 'l1'];
describe('Manuell lagerplacering', () => {
  it('aligns true edges after rotation and respects the first layer as anchor', () => {
    const p = make(square(-75, 40), square(75, 60, { rotation: 45 }), square(150));
    const q = arrange(p, ids, { type: 'align', axis: 'x', edge: -1 });
    expect(q.layers[0].x - 20).toBeCloseTo(75 - 30 * Math.SQRT2);
    expect(q.layers[1]).toBe(p.layers[1]);
    expect(q.layers[2]).toBe(p.layers[2]);
  });
  it('spaces mixed widths by their edges, preserving the leftmost item', () => {
    const p = make(square(120, 40), square(-100, 60), square(0, 20));
    const q = arrange(p, [...ids, 'l3'], { type: 'space', axis: 'x', gap: 10 });
    expect(q.layers.map((l) => l.x)).toEqual([-10, -100, -50]);
    expect(arrange(p, [...ids, 'l3'], { type: 'space', axis: 'x' }).layers[2].x).toBeCloseTo(15);
  });
  it('moves groups after loading, detaches copies and moves no locked or hidden layer', () => {
    const saved = arrange(make(square(-100), square(0), square(100)), ids, { type: 'group' });
    const p = parseProject(JSON.stringify(saved));
    expect(groupMembers(p, 'l1')).toEqual(['l1', 'l2']);
    const moved = alter(p, 'l1', { ...p.layers[0], x: -99, y: 240 });
    expect(moved.layers[1]).toMatchObject({ x: 1, y: 240 });
    expect(add(moved, [moved.layers[1]]).layers[3].group).toBeUndefined();
    for (const lock of [{ locked: true }, { hidden: true }, { side: 'front' as const }]) {
      const guarded = alter(p, 'l2', lock);
      expect(alter(guarded, 'l1', { x: -60 }).layers[1].x).toBe(0);
      expect(() => arrange(guarded, ids, { type: 'shift', x: 1, y: -2 })).toThrow();
    }
    expect(arrange(p, ids, { type: 'ungroup' }).layers[0].group).toBeUndefined();
    expect(() => parseProject(JSON.stringify({ ...p, layers: [{ ...p.layers[0], group: 123 }] }))).toThrow();
  });
  it('retains all physical checks and sources for a multi-layer move', () => {
    const p = make(square(-60, 40, { material: 'stone' }), square(60, 40, { material: 'stone' }));
    const q = arrange(p, ids, { type: 'shift', x: 15, y: -5 });
    expect(q.layers[1].x).toBe(75);
    expect(assemble(q).dots.length).toBe(assemble(p).dots.length);
    expect(assemble(arrange(p, ids, { type: 'align', axis: 'x', edge: 0 })).errors.length).toBeGreaterThan(0);
  });
  it('resizes independent shape height, reflects and reorders selected items', () => {
    const p = make(square(-100), square(0), square(100));
    const q = sizeShape(p, 'l2', 80, 30);
    expect(assemble(q).entries.find((e) => e.layer.id === 'l2')!.height).toBeCloseTo(30);
    expect(arrange(q, ids, { type: 'mirror', axis: 'y' }).layers[1]).toMatchObject({
      flip: true,
      rotation: 180,
    });
    expect(arrange(q, ids, { type: 'order', front: true }).layers.map((l) => l.id)).toEqual([
      'l3',
      'l1',
      'l2',
    ]);
  });
});
