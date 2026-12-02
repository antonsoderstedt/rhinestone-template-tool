import { describe, expect, it } from 'vitest';
import { snapSelectionToRows } from '../src/lib/rhinestone-engine/index';

const stone = (id: string, x: number, y: number, d = 3) => ({ id, center: { x, y }, holeDiameterMm: d });

describe('snapSelectionToRows', () => {
  it('straightens a wavy row to its average height and keeps the spacing along it', () => {
    const stones = [stone('a', 0, 10.4), stone('b', 4, 9.7), stone('c', 8, 10.2), stone('d', 12, 9.9)];
    const r = snapSelectionToRows(stones, new Set(stones.map((s) => s.id)));
    expect(r.rows).toBe(1);
    const ys = r.stones.map((s) => s.center.y);
    expect(new Set(ys).size).toBe(1);
    expect(ys[0]).toBeCloseTo(10.05, 3);
    expect(r.stones.map((s) => s.center.x)).toEqual([0, 4, 8, 12]);
    expect(r.moved).toBe(4);
  });

  it('keeps separate rows apart', () => {
    const stones = [stone('a', 0, 0.2), stone('b', 4, -0.1), stone('c', 0, 4.1), stone('d', 4, 3.9)];
    const r = snapSelectionToRows(stones, new Set(stones.map((s) => s.id)));
    expect(r.rows).toBe(2);
    expect(r.stones[0]!.center.y).toBe(r.stones[1]!.center.y);
    expect(r.stones[2]!.center.y).toBe(r.stones[3]!.center.y);
    expect(r.stones[2]!.center.y - r.stones[0]!.center.y).toBeGreaterThan(3.5);
  });

  it('leaves unselected stones alone and refuses a move that would break the floor', () => {
    const stones = [stone('a', 0, 10.3), stone('b', 4, 9.9), stone('wall', 4, 12.9)];
    // moving b up to ~10.1 is fine; but a wall 3 mm below b is closer than the floor if b were moved down: nothing selected moves into it
    const r = snapSelectionToRows(stones, new Set(['a', 'b']));
    expect(r.stones[2]).toBe(stones[2]);
    for (const s of r.stones) for (const o of r.stones) {
      if (s.id === o.id) continue;
      const before = Math.hypot(stones.find((x) => x.id === s.id)!.center.x - stones.find((x) => x.id === o.id)!.center.x, stones.find((x) => x.id === s.id)!.center.y - stones.find((x) => x.id === o.id)!.center.y);
      expect(Math.hypot(s.center.x - o.center.x, s.center.y - o.center.y)).toBeGreaterThanOrEqual(Math.min(3, before) - 1e-9);
    }
  });

  it('does nothing for fewer than two stones, or for rows that are already straight, and is deterministic', () => {
    const one = [stone('a', 0, 0)];
    expect(snapSelectionToRows(one, new Set(['a'])).moved).toBe(0);
    const straight = [stone('a', 0, 5), stone('b', 4, 5), stone('c', 8, 5)];
    expect(snapSelectionToRows(straight, new Set(['a', 'b', 'c'])).moved).toBe(0);
    const wavy = [stone('a', 0, 5.2), stone('b', 4, 4.8)];
    const ids = new Set(['a', 'b']);
    expect(snapSelectionToRows(wavy, ids)).toEqual(snapSelectionToRows(wavy, ids));
  });
});
