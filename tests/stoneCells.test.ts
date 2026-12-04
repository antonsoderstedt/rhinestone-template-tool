import { describe, expect, it } from 'vitest';
import { freeSlotsNear, snapToFreeSlot, typicalPitch } from '../app/editor/stoneCells';

const row = (n: number, pitch: number) => Array.from({ length: n }, (_, i) => ({ x: 10 + i * pitch, y: 10 }));

describe('stone cells', () => {
  it('finds the typical pitch of a row', () => {
    expect(typicalPitch(row(6, 4))).toBeCloseTo(4, 6);
    expect(typicalPitch([{ x: 0, y: 0 }])).toBeNull();
  });

  it('offers the places round the end of a row, never one that is taken', () => {
    const stones = row(3, 4); // x = 10, 14, 18
    const slots = freeSlotsNear(stones, { x: 22, y: 10 }, 4);
    expect(slots.some((s) => Math.abs(s.x - 22) < 1e-6 && Math.abs(s.y - 10) < 1e-6)).toBe(true);
    expect(slots.some((s) => Math.abs(s.x - 14) < 1e-6 && Math.abs(s.y - 10) < 1e-6)).toBe(false);
    for (const s of slots) for (const st of stones) expect(Math.hypot(s.x - st.x, s.y - st.y)).toBeGreaterThanOrEqual(4 * 0.9 - 1e-9);
  });

  it('snaps a point near a free place onto it, and leaves a faraway point alone', () => {
    const stones = row(3, 4);
    const snapped = snapToFreeSlot(stones, { x: 21.3, y: 10.4 }, 4)!;
    expect(snapped.x).toBeCloseTo(22, 6);
    expect(snapped.y).toBeCloseTo(10, 6);
    expect(snapToFreeSlot(stones, { x: 60, y: 60 }, 4)).toBeNull();
  });

  it('is deterministic', () => {
    expect(freeSlotsNear(row(4, 3.5), { x: 5, y: 5 }, 3.5)).toEqual(freeSlotsNear(row(4, 3.5), { x: 5, y: 5 }, 3.5));
  });
});
