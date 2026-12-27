import { describe, expect, it, vi } from 'vitest';
import { dragCard, libraryDrop, droppedProject } from '../app/studio3/ideas/libraryDrop';
import { createProject, parseProject, type Project } from '../app/studio3/project';
import { library, type IdeaItem } from '../app/studio3/ideas/ideas';
import { assemble } from '../app/studio3/scene';

const source = (): Project => ({
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#272733' },
  layers: [],
});
const dot = (x: number) => ({ x, y: 0, d: 2.54, ss: 'SS6', color: '#cc5577' });
const pic: IdeaItem = { name: 'Test', dots: [dot(-4), dot(4)] };
const xy = { x: 45.64, y: 251.54 };
function transfer() {
  const map = new Map();
  return {
    get types() {
      return [...map.keys()];
    },
    getData: (key: string) => map.get(key),
    setData: (key: string, value: string) => map.set(key, value),
    effectAllowed: '',
    dropEffect: '',
  } as unknown as DataTransfer;
}

describe('Library placement by drag', () => {
  it('inserts a copy at the requested garment position using the same dots and recipe as a click', () => {
    const p = source();
    const q = droppedProject(p, pic, xy);
    const item = assemble(parseProject(JSON.stringify(q))).entries[0];
    expect(item.layer).toMatchObject({ ...xy, side: 'back', kind: 'dots' });
    expect(item.dots[0].x).toBeCloseTo(xy.x - 4);
    expect(item.dots[0].y).toBeCloseTo(xy.y);
    const recipe = droppedProject(p, library[0].create(), xy);
    expect(recipe.layers[0]).toMatchObject({ ...xy, kind: 'recipe' });
    expect(p.layers).toHaveLength(0);
  });
  it('leaves project untouched if outside, colliding, malformed or requiring review', () => {
    const p = droppedProject(source(), pic, xy);
    expect(() => droppedProject(p, pic, xy)).toThrow();
    expect(() => droppedProject(p, pic, { x: -1900, y: 630 })).toThrow();
    expect(() => droppedProject(p, pic, { x: NaN, y: 30 })).toThrow();
    expect(() => droppedProject(p, { ...pic, review: { omitted: 1, total: 3 } }, { x: 0, y: 206 })).toThrow();
    expect(p.layers).toHaveLength(1);
  });
  it('only accepts an active same-project drag once and puts no design data on the transfer', () => {
    const p = source(),
      set = vi.fn(() => true as const),
      notify = vi.fn();
    const t = transfer();
    const event = { dataTransfer: t, preventDefault: vi.fn() } as never;
    const drop = (q: Project, blocked = false) =>
      libraryDrop(q, () => xy, set, notify, blocked).onDrop(event);
    drop(p);
    expect(set).not.toHaveBeenCalled();
    dragCard(t, p, pic);
    expect(t.types).toHaveLength(1);
    expect(t.getData(t.types[0])).not.toContain('Test');
    drop(source());
    expect(set).not.toHaveBeenCalled();
    dragCard(t, p, pic);
    drop(p, true);
    expect(set).not.toHaveBeenCalled();
    dragCard(t, p, pic);
    drop(p);
    drop(p);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]).toEqual([droppedProject(p, pic, xy), 'l1']);
  });
});
