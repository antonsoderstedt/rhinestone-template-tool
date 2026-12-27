import { describe, it, expect } from 'vitest';
import { filterEntries, browseInfo, stockBySize } from '../app/studio3/ideas/libraryFilters';
import { library, libraryOption, loadBundle, type Entry } from '../app/studio3/ideas/ideas';
import { collisions } from '../src/lib/rhinestone-engine/studio3';
import { gap, holes } from '../app/studio3/project';

const items = loadBundle({
  version: 1,
  designs: [
    {
      id: 'a',
      title: 'Zebra',
      category: 'Rock',
      count: 4,
      data: 'a'.repeat(44),
      group: 'copy',
      styles: [[null, 'SS10', 3.3]],
      metrics: { ow: 110, oh: 50, minW: 115, minH: 52, sizes: { SS10: 4 } },
    },
    {
      id: 'b',
      title: 'Arrow',
      category: 'Grafiskt',
      count: 7,
      data: 'a'.repeat(76),
      group: 'original',
      styles: [[null, 'SS6', 2.54]],
      metrics: { ow: 65, oh: 60, minW: 55, minH: 50, sizes: { SS6: 7 } },
    },
  ],
});
const first = items[0],
  second = items[1];
const area = { width: 100, height: 70, label: 'Ficka' };

describe('Library hints', () => {
  it('filters from metadata alone without decoding the entire catalog', () => {
    expect(items).toHaveLength(2);
    expect(filterEntries(items, { size: 'SS10', quality: 'copy', tag: 'Djur' })).toEqual([first]);
    expect(filterEntries(items, { fit: 'yes' }, area)).toEqual([second]);
    expect(filterEntries(items, { fit: 'no' }, area)).toEqual([first]);
    expect(filterEntries(items, { width: '114', height: '70' })).toEqual([second]);
    expect(filterEntries(items, { height: '50' })).toEqual([]);
    expect(filterEntries(items, { order: 'az' })).toEqual([second, first]);
    expect(filterEntries(items, { order: 'many' })).toEqual([second, first]);
    expect(filterEntries(items, { order: 'few' })).toEqual([first, second]);
    expect(browseInfo(first)?.width).toBe(115);
    expect(browseInfo(second)?.width).toBe(65);
  });
  it('uses combined size stock only as a hint, allows an exact budget and handles invalid templates', () => {
    const stock = stockBySize({
      'SS10/#112233': { available: 1 },
      'SS10/#125566': { available: 3 },
      'SS6/#000000': { available: 6 },
    });
    expect(filterEntries(items, { stock: true }, area, stock)).toEqual([first]);
    expect(filterEntries(items, { budget: '4' })).toEqual([first]);
    const invalid: Entry = {
      ...library[0],
      create() {
        throw Error('Broken template');
      },
    };
    expect(filterEntries([invalid], { fit: 'yes' }, area)).toEqual([]);
    expect(filterEntries([invalid], {})).toEqual([invalid]);
    expect(filterEntries(library, { tag: 'Fjäril', size: 'SS6' })).toContain(library[0]);
  });
  it('recalculates recipe sizes and preserves every dot and calibrated diameter in compact copies', () => {
    const recipe = library[0].create();
    expect(libraryOption(recipe, 'SS10', false).recipe?.ss).toBe('SS10');
    expect(libraryOption(recipe, '', false)).toBe(recipe);
    const dots = [0, 12, 24].map((x) => ({ x, y: 0, ss: 'SS10', color: '#667788', d: 3.63 }));
    const original = { name: 'Test', dots, width: 27.63, height: 3.63 };
    const compact = libraryOption(original, '', true);
    expect(compact.width!).toBeLessThan(27.63);
    expect(compact.dots!.map((d) => d.d)).toEqual([3.63, 3.63, 3.63]);
    const changed = libraryOption(original, 'SS6', true);
    expect(changed.dots!.map((d) => d.d)).toEqual([holes.SS6, holes.SS6, holes.SS6]);
    expect(collisions(changed.dots!, gap)).toEqual([]);
    expect(original.dots).toEqual(dots);
    expect(() => libraryOption(original, 'SS99', false)).toThrow();
  });
});
