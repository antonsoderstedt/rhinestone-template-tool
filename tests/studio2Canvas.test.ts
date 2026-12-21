import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// Evaluate the actual browser module in its own scope, without a DOM.
const math = runInNewContext(readFileSync('studio2/canvasGeometry.js', 'utf8') + '\ncanvasGeometry20');
const area = { w: 100, h: 120, x: 0, y: 0 };
const rect = (x: number, y = 0, w = 10, h = 10, a = 0) => ({ x, y, w, h, a });

describe('Studio 2 object guides', () => {
  it('measures overflow from rotated hole edges with a fixed outer reference and an inner seam', () => {
    const zone = ['Bakficka', -106, 185, 80, 80];
    const holes = [
      { x: 10, y: 29, d: 2.64 },
      { x: 10, y: -7, d: 2.54 },
    ];
    const a = math.zonePlacement(holes, zone, -106, 185, 10);
    expect([a.x, a.y]).toEqual([-40, -40]);
    expect(a.misses).toBe(1);
    expect(a.overflow.bottom).toBeCloseTo(0.32, 6);
    const moved = holes.map((p) => ({ ...p, x: p.x + 12, y: p.y - 3 }));
    const b = math.zonePlacement(moved, zone, -106, 185, 10);
    expect(b.misses).toBe(0);
    expect(b.left - a.left).toBeCloseTo(12, 6);
    expect(b.top - a.top).toBeCloseTo(-3, 6);
  });
  it('uses the closest feature on each axis and ignores invisible targets', () => {
    const others = math.units([rect(18, 30), rect(20, 33), { ...rect(9.8, 33), hidden: true }]);
    const result = math.snap(rect(9.8, 28.1), others, [area], 2);
    expect(result.x).toBeCloseTo(0.2);
    expect(result.y).toBeCloseTo(-0.1);
    expect(result.guides).toEqual([
      { axis: 'x', value: 15 },
      { axis: 'y', value: 28 },
    ]);
    expect(math.snap(rect(9.8, 28.1), others, [area], 0.01).guides).toEqual([]);
  });

  it('aligns rotated object edges and the workspace centre', () => {
    const b = math.box([rect(44.7, 0.2, 20, 10, 90)]);
    const result = math.snap(b, [], [area], 0.4);
    expect(result.x).toBeCloseTo(0.3);
    expect(result.y).toBeCloseTo(-0.2);
  });

  it('shows both equal gaps when inserting or extending a line', () => {
    const a = rect(0),
      b = rect(40, 0, 20);
    const result = math.snap(rect(17.7), [a, b], [], 0.5);
    expect(result.x).toBeCloseTo(-0.2);
    expect(result.guides[0]).toEqual({
      axis: 'x',
      gap: 7.5,
      spans: [
        [5, 12.5],
        [22.5, 30],
      ],
    });
    expect(math.snap(rect(79.8), [a, b], [], 0.5).x).toBeCloseTo(0.2);
    expect(math.snap(rect(-35.25), [a, b], [], 0.5).x).toBeCloseTo(0.25);
    expect(math.snap(rect(79.8, 30), [a, b], [], 0.5).x).toBe(0);
  });

  it('distributes rotated groups using edge distances and leaves outside objects fixed', () => {
    const objects = [rect(0), { ...rect(24), group: 'A' }, { ...rect(34), group: 'A' }, rect(80, 0, 10, 20, 90)];
    const result = math.arrange(objects, area, 'spaceX');
    expect(result.gap).toBeCloseTo(22.5);
    expect(result.shifts).toEqual([{ members: objects.slice(1, 3), x: 8.5, y: 0 }]);
    expect(objects[1].x).toBe(24);
    expect(math.arrange([{ ...objects[0], locked: true }, ...objects.slice(1)], area, 'spaceX').error).toBe(
      'locked'
    );
    expect(math.arrange(objects.slice(0, 3), area, 'spaceY').error).toBe('count');
  });

  it('supports exact spacing with decimals and refuses overlapping automatic gaps', () => {
    expect(math.arrange([rect(0), rect(1), rect(2)], area, 'spaceX').error).toBe('overlap');
    const placed = math.arrange([rect(0), rect(0, 5)], area, 'spaceY', 2.675);
    expect(placed.shifts[0].y).toBeCloseTo(7.675, 9);
    expect(math.arrange([rect(0)], area, 'align5').shifts[0].y).toBeCloseTo(55);
    const aligned = math.arrange(
      [
        { ...rect(3), group: 'A' },
        { ...rect(10), group: 'A' },
      ],
      area,
      'align0'
    );
    expect(aligned.shifts[0].x).toBeCloseTo(-48);
  });
});

describe('Studio 2 local stone changes', () => {
  const sizes = { SS6: 2, SS10: 3 };
  const o = { w: 20, h: 12, gap: 1, ss: 'SS6', original: false };
  const original = [
    [-4, 0, '#ff0000'],
    [0, 0, '#00ff00'],
    [4, 0, '#0000ff'],
  ];
  const stoneEdits20 = [
    { u: -0.2, v: 0, x: -0.25, y: -0.25, ss: 'SS10', color: '#334455' },
    { u: 0, v: 0, hidden: true },
  ];

  it('overlays one move, colour and size plus one removal, without modifying the source', () => {
    const data = JSON.parse(JSON.stringify({ ...o, stoneEdits20 }));
    const result = math.editStones(original, data, sizes);
    expect(result.length).toBe(2);
    expect(result[0].slice(0, 4)).toEqual([-5, -3, '#334455', 'SS10']);
    expect(result[1][2]).toBeUndefined();
    expect(original[0]).toEqual([-4, 0, '#ff0000']);
    expect(original.length).toBe(3);
    expect(data.stoneEdits20).toEqual(stoneEdits20);
  });

  it('anchors to regenerated stones after resize and recovers when a collision clears', () => {
    const data = { ...o, w: 40, stoneEdits20 };
    const regenerated = [
      [-7.9, 0],
      [0.1, 0],
      [8, 0],
    ];
    const result = math.editStones(regenerated, data, sizes);
    expect(result[0][0]).toBeCloseTo(-10);
    expect(result.pending20).toBe(0);
    const blocked = math.editStones([...regenerated, [-10, -5]], data, sizes);
    expect(blocked.blocked20).toBe(true);
    expect(blocked[0][0]).toBe(-10);
    expect(math.editStones(regenerated, data, sizes)[0][0]).toBe(-10);
    expect(math.editStones([[12, 0]], data, sizes).pending20).toBe(2);
  });

  it('validates project overlays before use', () => {
    expect(math.validEdits(stoneEdits20, sizes)).toBe(true);
    for (const patch of [{ ss: 'SS99' }, { x: Infinity, y: 0 }, { color: 'red' }, { u: null }, { x: 1 }]) {
      expect(math.validEdits([{ u: 0, v: 0, ...patch }], sizes)).toBe(false);
    }
  });

  it('checks calibrated holes when manual spacing is tighter than a production profile allows', () => {
    const data = { ...o, stoneEdits20: [{ u: -0.2, v: 0, x: -0.15, y: 0 }] };
    expect(math.editStones(original, data, sizes).pending20).toBe(0);
    const larger = math.editStones(original, data, sizes, { ...sizes, SS6: 2.8 });
    expect(larger.blocked20).toBe(true);
    expect(larger[0][0]).toBe(-3);
  });

  it('keeps both moves, identifies just the blocked one and recovers without moving the other centre', () => {
    const sizes = { SS6: 2.54 };
    const valid = { u: 0.5, v: 0, x: 0.6, y: 0 };
    const conflict = { u: 0.25, v: 0, x: -0.095, y: 0 };
    const missing = { u: -1, v: 0, color: '#123456' };
    const data = { ...o, stoneEdits20: [valid, conflict, missing] };
    const points = [
      [-5, 0],
      [5, 0],
      [10, 0],
    ];
    const first = math.editStones(points, data, sizes);
    expect(first.pending20).toBe(1);
    const tighter = math.editStones(points, data, sizes, { SS6: 2.64 });
    expect(tighter.map(([x]: number[]) => x)).toEqual([-5, -1.9, 12]);
    expect(tighter.pending20).toBe(2);
    expect(tighter.unresolved20).toEqual([conflict, missing]);
    const kept = data.stoneEdits20.filter((edit) => !tighter.unresolved20.includes(edit));
    const reset = math.editStones(points, { ...data, stoneEdits20: kept }, sizes, { SS6: 2.64 });
    expect(reset.pending20).toBe(0);
    expect(reset.map(([x]: number[]) => x)).toEqual([-5, 5, 12]);
  });

  it('flags both moves when the colliding pair consists of two edited stones', () => {
    const a = { u: -0.2, v: 0, x: -0.04, y: 0 };
    const b = { u: 0, v: 0, x: 0.04, y: 0 };
    const result = math.editStones(original, { ...o, stoneEdits20: [a, b] }, sizes);
    expect(result.unresolved20).toEqual([a, b]);
    expect(result.blocked20).toBe(true);
  });

  it('lets the editor repair disjoint conflicts one at a time and rejects replacement conflicts', () => {
    const original = [
      [-8, 0],
      [-4, 0],
      [4, 0],
      [8, 0],
    ];
    const left = { u: -0.2, v: 0, x: -0.3, y: 0 };
    const right = { u: 0.2, v: 0, x: 0.3, y: 0 };
    const resolve = (a: number, b = right) =>
      math.editStones(original, { ...o, stoneEdits20: [{ ...left, x: a }, b] }, sizes);
    const blocked = resolve(left.x);
    const half = resolve(-0.2);
    const clear = resolve(-0.2, { ...right, x: 0.2 });
    expect(half.pending20).toBe(1);
    expect(math.repairAllowed(blocked, half)).toBe(true);
    expect(math.repairAllowed(half, clear)).toBe(true);
    expect(math.repairAllowed(blocked, resolve(-0.31, { ...right, x: 0.2 }))).toBe(false);
    expect(math.repairAllowed(half, blocked)).toBe(false);
  });

  it('keeps a colour on the correct mirrored half after a long move along a curved path', () => {
    const meta = { row: 1, t: 0.5, mirror: true };
    const data = { ...o, stoneEdits20: [{ u: 0, v: 0, color: '#334455', row20: meta }] };
    const path = [false, true].map((mirror) =>
      Object.assign([mirror ? -8 : 8, 0], { row4: { ...meta, mirror, n: 14, loop: false } })
    );
    const result = math.editStones(path, data, sizes);
    expect(result.pending20).toBe(0);
    expect(result[0][2]).toBeUndefined();
    expect(result[1][2]).toBe('#334455');
    expect(math.validEdits(data.stoneEdits20, sizes)).toBe(true);
    expect(math.validEdits([{ u: 0, v: 0, row20: { ...meta, t: 1.1 } }], sizes)).toBe(false);
  });
});
