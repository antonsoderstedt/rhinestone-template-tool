import { describe, expect, it } from 'vitest';
import { fillGapsInSelection } from '../src/lib/rhinestone-engine/index';

const stone = (id: string, x: number, y: number, d = 3) => ({ id, center: { x, y }, holeDiameterMm: d, stoneSize: 'SS10' as const });
// a 5x5 lattice at pitch 4 with the middle stone missing
const lattice = (skip: Array<[number, number]> = []) => {
  const out: ReturnType<typeof stone>[] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    if (skip.some(([sr, sc]) => sr === r && sc === c)) continue;
    out.push(stone(`s-${r}-${c}`, c * 4, r * 4));
  }
  return out;
};
const minDist = (list: ReturnType<typeof stone>[]) => {
  let m = Infinity;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, Math.hypot(list[i].center.x - list[j].center.x, list[i].center.y - list[j].center.y));
  return m;
};

describe('fillGapsInSelection (plan 3.1)', () => {
  it('puts one stone in the hole in the middle of a lattice, and only there', () => {
    const stones = lattice([[2, 2]]);
    const r = fillGapsInSelection(stones, new Set(stones.map((s) => s.id)), { pitchMm: 4, minCentreDistanceMm: 3 });
    expect(r.added).toHaveLength(1);
    expect(r.added[0]!.center.x).toBeCloseTo(8, 0);
    expect(r.added[0]!.center.y).toBeCloseTo(8, 0);
    expect(r.stones).toHaveLength(stones.length + 1);
  });

  it('never breaks the collision floor and gives the new stones unique ids', () => {
    const stones = lattice([[1, 1], [2, 2], [3, 3]]);
    const r = fillGapsInSelection(stones, new Set(stones.map((s) => s.id)), { pitchMm: 4, minCentreDistanceMm: 3 });
    expect(r.added.length).toBeGreaterThanOrEqual(3);
    expect(minDist(r.stones)).toBeGreaterThanOrEqual(3 - 1e-9);
    expect(new Set(r.stones.map((s) => s.id)).size).toBe(r.stones.length);
  });

  it('adds nothing to a full lattice, to open space outside the shape, or to a selection that is too small', () => {
    const full = lattice();
    expect(fillGapsInSelection(full, new Set(full.map((s) => s.id)), { pitchMm: 4, minCentreDistanceMm: 3 }).added).toHaveLength(0);
    const two = [stone('a', 0, 0), stone('b', 10, 0)];
    expect(fillGapsInSelection(two, new Set(['a', 'b'])).added).toHaveLength(0);
  });

  it('does not fill a gap whose surroundings are not selected, and leaves other stones untouched', () => {
    const stones = lattice([[2, 2]]);
    const selected = new Set(stones.filter((s) => s.center.x < 8).map((s) => s.id)); // only the left part
    const r = fillGapsInSelection(stones, selected, { pitchMm: 4, minCentreDistanceMm: 3 });
    expect(r.added).toHaveLength(0);
    for (const s of stones) expect(r.stones.find((o) => o.id === s.id)).toBe(s);
  });

  it('is deterministic', () => {
    const stones = lattice([[2, 2]]);
    const sel = new Set(stones.map((s) => s.id));
    expect(fillGapsInSelection(stones, sel, { pitchMm: 4 })).toEqual(fillGapsInSelection(stones, sel, { pitchMm: 4 }));
  });
});

describe('fillGapsInSelection on a big selection', () => {
  it('handles thousands of stones quickly and fills only the holes', () => {
    const stones: ReturnType<typeof stone>[] = [];
    const holes = new Set(['10-10', '30-20', '45-50']);
    for (let r = 0; r < 60; r++) for (let c = 0; c < 60; c++) if (!holes.has(`${r}-${c}`)) stones.push(stone(`s-${r}-${c}`, c * 4, r * 4));
    const started = Date.now();
    const r = fillGapsInSelection(stones, new Set(stones.map((s) => s.id)), { pitchMm: 4, minCentreDistanceMm: 3 });
    expect(r.added).toHaveLength(3);
    expect(Date.now() - started).toBeLessThan(8000);
  }, 20_000);
});

describe('fillGapsInSelection with a floor wider than two pitches', () => {
  it('never puts a stone inside the floor of any stone, however wide the floor is', () => {
    const stones: ReturnType<typeof stone>[] = [];
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) if (!(r === 5 && c === 5)) stones.push(stone(`w-${r}-${c}`, c * 4, r * 4));
    const floor = 9; // more than two pitches (8 mm)
    const r = fillGapsInSelection(stones, new Set(stones.map((x) => x.id)), { pitchMm: 4, minCentreDistanceMm: floor });
    for (const a of r.added) for (const b of r.stones) {
      if (a.id === b.id) continue;
      expect(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y)).toBeGreaterThanOrEqual(floor - 1e-9);
    }
  });
});
