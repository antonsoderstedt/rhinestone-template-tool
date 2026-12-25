import { describe, expect, it } from 'vitest';
import {
  createProject,
  parseProject,
  checkEditableProject,
  moveToModel,
  past,
  next,
  commit,
  historyOf,
  projectName,
  resize,
  matrixPoint,
  shape,
  add,
  alter,
  centered,
} from '../app/studio3/project';

describe('Studio 3 • independent project format', () => {
  const p = createProject();
  it('preserves the face, order, physical size and the original across undo', () => {
    const h = historyOf(p),
      layer = p.layers[0];
    const changed = commit(h, alter(p, layer.id, { name: 'Vänster', x: -80, rotation: 35 }));
    expect(past(changed).present).toEqual(p);
    expect(next(past(changed)).present.layers[0].x).toBe(-80);
    expect(parseProject(JSON.stringify(changed.present))).toEqual(changed.present);
    const moved = moveToModel(changed.present, { ...p.garment, size: 'XL' });
    expect(moved.layers[0].width).toBe(layer.width);
    expect(moved.layers[0].side).toBe('back');
    expect(p.layers[0].name).not.toBe('Vänster');
    expect(projectName('  ')).not.toBe('');
  });
  it('keeps locks and restricts untrusted inputs', () => {
    const layer = p.layers[0],
      locked = alter(p, layer.id, { locked: true });
    expect(alter(locked, layer.id, { x: 444 })).toBe(locked);
    for (const edit of [
      { x: Infinity },
      { id: 42 },
      { width: -5 },
      { color: 'url(//h)' },
      { kind: 'unknown' },
      { rotation: 1e30 },
      { side: 'other' },
    ])
      expect(() => parseProject(JSON.stringify({ ...p, layers: [{ ...layer, ...edit }] }))).toThrow();
    expect(() =>
      parseProject(JSON.stringify({ ...p, garment: { ...p.garment, photo: 'https://example.org' } }))
    ).toThrow();
    expect(() => parseProject(JSON.stringify({ ...p, layers: [layer, layer] }))).toThrow();
    expect(() =>
      parseProject(JSON.stringify({ ...p, garment: { ...p.garment, model: '__proto__' } }))
    ).toThrow();
    expect(() => parseProject(JSON.stringify({}))).toThrow();
  });
  it('rotates around the centre and mirrors the entire placement', () => {
    const layer = { ...p.layers[0], x: -115, y: 170, rotation: 90, flip: false };
    const a = matrixPoint(layer, { x: 0, y: 10 }),
      b = matrixPoint(layer, { x: 0, y: 10 }, true);
    expect(a.x).toBeCloseTo(-125);
    expect(b.x).toBeCloseTo(125);
    expect(a.y).toBeCloseTo(170);
    const pair = add(p, [layer, layer]);
    expect(new Set(pair.layers.map((l) => l.id)).size).toBe(pair.layers.length);
    const square = centered([shape('heart')], 95);
    expect(square.width).toBeCloseTo(95);
    expect(resize(layer, 180).width).toBe(180);
  });
});

it('rejects an unsavable geometry edit before it replaces a valid draft', () => {
  const p = createProject();
  const ring = Array.from({ length: 10_483 }, (_, i) => ({ x: i % 100, y: 3 }));
  const item = { ...p.layers[0], kind: 'shape' as const, recipe: undefined, rings: [ring] };
  p.layers = Array.from({ length: 15 }, (_, i) => ({ ...item, id: 'l' + i }));
  expect(() => checkEditableProject(p)).not.toThrow();
  const tooMany = { ...p, layers: [...p.layers, { ...item, id: 'l20' }] };
  expect(() => checkEditableProject(tooMany)).toThrow(/160 000/);
  expect(() => parseProject(JSON.stringify(tooMany))).toThrow();
  expect(parseProject(JSON.stringify(p)).layers).toHaveLength(15);
});
