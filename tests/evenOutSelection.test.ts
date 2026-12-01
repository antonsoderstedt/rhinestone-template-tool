import { describe, expect, it } from 'vitest';
import { evenOutSelection } from '../src/lib/rhinestone-engine/index';

const stone = (id: string, x: number, y: number, d = 3) => ({ id, center: { x, y }, holeDiameterMm: d });
const minDist = (list: ReturnType<typeof stone>[]) => {
  let m = Infinity;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, Math.hypot(list[i].center.x - list[j].center.x, list[i].center.y - list[j].center.y));
  return m;
};

describe('evenOutSelection (plan 3.1)', () => {
  const row = [stone('a', 0, 0), stone('b', 4, 0), stone('c', 8, 0), stone('d', 9.5, 0), stone('e', 14, 0)];

  it('opens up a crowded pair, never breaks the floor and never moves unselected stones', () => {
    const r = evenOutSelection(row, new Set(['c', 'd']), { pitchMm: 4, minCentreDistanceMm: 3, maxMoveMm: 1.5 });
    const c = r.stones.find((s) => s.id === 'c')!;
    const d = r.stones.find((s) => s.id === 'd')!;
    expect(Math.hypot(c.center.x - d.center.x, c.center.y - d.center.y)).toBeGreaterThan(1.5);
    expect(minDist(r.stones)).toBeGreaterThanOrEqual(Math.min(3, minDist(row)) - 1e-9);
    for (const id of ['a', 'b', 'e']) expect(r.stones.find((s) => s.id === id)).toBe(row.find((s) => s.id === id));
    expect(r.moved).toBeGreaterThan(0);
  });

  it('keeps stones within the allowed move', () => {
    const r = evenOutSelection(row, new Set(['c', 'd']), { pitchMm: 4, minCentreDistanceMm: 3, maxMoveMm: 0.5 });
    for (const s of r.stones) {
      const home = row.find((o) => o.id === s.id)!;
      expect(Math.hypot(s.center.x - home.center.x, s.center.y - home.center.y)).toBeLessThanOrEqual(0.5 + 1e-6);
    }
  });

  it('leaves an already even selection alone, and an empty one', () => {
    const even = [stone('a', 0, 0), stone('b', 4, 0), stone('c', 8, 0)];
    expect(evenOutSelection(even, new Set(['a', 'b', 'c']), { pitchMm: 4 }).moved).toBe(0);
    expect(evenOutSelection(even, new Set()).moved).toBe(0);
  });

  it('is deterministic', () => {
    const o = { pitchMm: 4, minCentreDistanceMm: 3 };
    expect(evenOutSelection(row, new Set(['c', 'd']), o)).toEqual(evenOutSelection(row, new Set(['c', 'd']), o));
  });
});
