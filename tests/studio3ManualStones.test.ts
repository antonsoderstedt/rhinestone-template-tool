import { describe, expect, it } from 'vitest';
import {
  add,
  createProject,
  holes,
  layerBase,
  parseProject,
  shape,
  type Layer,
} from '../app/studio3/project';
import { arrange, groupMembers } from '../app/studio3/layout/arrange';
import { assemble } from '../app/studio3/scene';
import { stoneChange, pickedStones } from '../app/studio3/layout/stoneEdit';

const dots = [-9, -3, 3, 9].map((x) => ({ x, y: 0, color: '#fbdafa', ss: 'SS6', d: holes.SS6 }));
const make = (patch: Partial<Layer> = {}) => {
  const p = add(
    { ...createProject(), garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#191a2c' }, layers: [] },
    [layerBase('dots', 'Slinga', { x: -60, y: 180, pair: true, width: 18 + holes.SS6, dots, ...patch })]
  );
  const scene = assemble(p);
  return { p, scene, entry: scene.entries[0] };
};
const one = new Set([1]);
describe('Direct edits no AI', () => {
  it('keeps the replacement in the original group when editing an individual stone on paired artwork', () => {
    const p = createProject();
    const grouped = arrange(
      p,
      p.layers.map((l) => l.id),
      { type: 'group' }
    );
    const result = stoneChange(grouped, assemble(grouped), 'l1', one, { remove: true });
    const next = parseProject(JSON.stringify(result.p));
    expect(groupMembers(next, result.id)).toHaveLength(4);
    expect(assemble(next).dots).toHaveLength(470);
  });
  it('selection on the mirrored side addresses the source once and keeps other stone centres', () => {
    const source = make();
    const before = source.scene.dots;
    const region = [
      { x: 60, y: 170 },
      { x: 70, y: 170 },
      { x: 70, y: 190 },
      { x: 60, y: 190 },
    ];
    const chosen = pickedStones(source.entry, region);
    expect([...chosen!].sort()).toEqual([0, 1]);
    const edit = stoneChange(source.p, source.scene, 'l1', chosen, { color: '#223344', ss: 'SS8' });
    const after = assemble(parseProject(JSON.stringify(edit.p))).dots;
    expect(edit.blocked).toBeFalsy();
    expect(after).toHaveLength(8);
    for (const [i, d] of after.entries()) {
      expect(d.x).toBeCloseTo(before[i].x);
      expect(d.y).toBeCloseTo(before[i].y);
      expect(d.color).toBe(i % 4 < 2 ? '#223344' : '#fbdafa');
      expect(d.d).toBe(i % 4 < 2 ? holes.SS8 : holes.SS6);
    }
  });
  it('nudges in garment coordinates on rotated flipped artwork, mirrored side follows', () => {
    const { p, scene } = make({ rotation: 32, flip: true });
    const edit = stoneChange(p, scene, 'l1', one, { offset: { x: 0.5, y: -1.5 } });
    expect(edit.blocked).toBeFalsy();
    const d = edit.entry.dots;
    expect(d[1].x - scene.dots[1].x).toBeCloseTo(0.5);
    expect(d[1].y - scene.dots[1].y).toBeCloseTo(-1.5);
    expect(d[5].x - scene.dots[5].x).toBeCloseTo(-0.5);
    expect(d[5].y - scene.dots[5].y).toBeCloseTo(-1.5);
    expect(d[0].x).toBeCloseTo(scene.dots[0].x);
  });
  it('allows thinning only a region, never silently deletes the entire layer or bypasses collisions', () => {
    const { p, scene } = make();
    expect(stoneChange(p, scene, 'l1', one, { offset: { x: 6, y: 0 } }).blocked).toMatch(/tätt/);
    expect(stoneChange(p, scene, 'l1', new Set([0, 1]), { keep: 0.5 }).entry.local).toHaveLength(3);
    expect(stoneChange(p, scene, 'l1', one, { remove: true }).entry.local).toHaveLength(3);
    expect(() => stoneChange(p, scene, 'l1', undefined, { remove: true })).toThrow(/hela lagret/i);
    expect(() => stoneChange(p, scene, 'l1', new Set([0, 1, 2, 3]), { remove: true })).toThrow(/alla stenar/);
    expect(() => stoneChange(p, scene, 'l1', new Set(), { color: '#123456' })).toThrow(/markering/i);
  });
  it('retains the hidden parametric layer and saves a separate approved copy', () => {
    const { p, scene } = make({ kind: 'shape', rings: [shape('square')], width: 40, dots: undefined });
    const edit = stoneChange(p, scene, 'l1', one, { color: '#123456' });
    expect(edit.p.layers[0]).toEqual({ ...p.layers[0], hidden: true });
    expect(edit.id).toBe('l2');
    expect(edit.p.layers[1].dots![1].color).toBe('#123456');
    expect(p.layers).toHaveLength(1);
    expect(parseProject(JSON.stringify(edit.p)).layers[1].kind).toBe('dots');
  });
  it('rejects stale indexes, stale project/scene, locked layers and invalid stone sizes', () => {
    const { p, scene } = make({ locked: true });
    expect(() => stoneChange(p, scene, 'l1', one, { isolated: true })).toThrow(/låst/);
    const editable = make();
    expect(() => stoneChange(editable.p, scene, 'l1', one, { isolated: true })).toThrow();
    expect(() => stoneChange(editable.p, editable.scene, 'l1', new Set([7]), { isolated: true })).toThrow();
    expect(() => stoneChange(editable.p, editable.scene, 'l1', one, { ss: 'constructor' })).toThrow();
  });
});
