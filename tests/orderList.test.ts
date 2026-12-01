import { describe, expect, it } from 'vitest';
import { createOrderList, orderListText } from '@/src/lib/rhinestone-engine/index';

const stones = (size: 'SS10' | 'SS6', colour: string | null, n: number) =>
  Array.from({ length: n }, () => ({ stoneSize: size, colour }));

describe('createOrderList', () => {
  it('splits by size and colour and the counts add up to the stone count', () => {
    const all = [...stones('SS10', '#f3f4f8', 420), ...stones('SS6', '#1c1c21', 310), ...stones('SS10', '#d4af37', 5)];
    const list = createOrderList(all, { colourLabel: (h) => (h === '#f3f4f8' ? 'Crystal' : h === '#1c1c21' ? 'Jet' : 'Gold') });
    expect(list.lines.map((l) => `${l.stoneSize} ${l.colourLabel} ${l.count}`)).toEqual([
      'SS6 Jet 310', 'SS10 Crystal 420', 'SS10 Gold 5',
    ]);
    expect(list.totalStones).toBe(all.length);
    expect(list.lines.reduce((s, l) => s + l.count, 0)).toBe(all.length);
  });

  it('rounds spare and packs per line', () => {
    const list = createOrderList(stones('SS10', '#f3f4f8', 200), { wastePercent: 10, packSizeStones: 144 });
    expect(list.lines[0].countWithSpare).toBe(220);
    expect(list.lines[0].packs).toBe(2);
  });

  it('treats stones without colour as one plain group and merges upper/lower case hex', () => {
    const list = createOrderList([...stones('SS10', null, 3), ...stones('SS10', '#ABCDEF', 1), ...stones('SS10', '#abcdef', 1)]);
    expect(list.lines).toHaveLength(2);
    expect(list.lines.find((l) => l.colour === null)?.count).toBe(3);
    expect(list.lines.find((l) => l.colour === '#abcdef')?.count).toBe(2);
  });

  it('prices by size and leaves unpriced lines without cost', () => {
    const list = createOrderList([...stones('SS10', '#111111', 100), ...stones('SS6', '#111111', 10)], { pricePerPackBySize: { SS10: 5 } });
    expect(list.lines.find((l) => l.stoneSize === 'SS10')?.cost).toBe(5);
    expect(list.lines.find((l) => l.stoneSize === 'SS6')?.cost).toBeNull();
    expect(list.totalCost).toBe(5);
  });

  it('is deterministic and prints text', () => {
    const a = createOrderList(stones('SS10', '#f3f4f8', 420), { colourLabel: () => 'Crystal' });
    expect(createOrderList(stones('SS10', '#f3f4f8', 420), { colourLabel: () => 'Crystal' })).toEqual(a);
    expect(orderListText(a)).toContain('SS10 Crystal ×420 (462 with 10% spare, 4 packs)');
  });

  it('handles an empty design', () => {
    const list = createOrderList([]);
    expect(list.lines).toEqual([]);
    expect(list.totalCost).toBeNull();
  });
});

import { savedStoneToEditableStone } from '../app/editor/projectPersistence';
import { stoneColourOf } from '../app/editor/stoneColours';

describe('colour survives save and open (plan 3.2)', () => {
  it('a saved stone colour comes back as the same colour and gives the same order list', () => {
    const saved = [
      { id: 'a', x: 1, y: 1, stoneSize: 'SS10' as const, holeDiameterMm: 3, stoneColour: '#f3f4f8' },
      { id: 'b', x: 2, y: 1, stoneSize: 'SS10' as const, holeDiameterMm: 3, stoneColour: '#d4af37' },
      { id: 'c', x: 3, y: 1, stoneSize: 'SS10' as const, holeDiameterMm: 3 },
    ];
    const back = saved.map(savedStoneToEditableStone);
    expect(back.map(stoneColourOf)).toEqual(['#f3f4f8', '#d4af37', null]);
    const list = createOrderList(back.map((s) => ({ stoneSize: s.stoneSize, colour: stoneColourOf(s) })));
    expect(list.totalStones).toBe(3);
    expect(list.lines).toHaveLength(3);
  });
});
