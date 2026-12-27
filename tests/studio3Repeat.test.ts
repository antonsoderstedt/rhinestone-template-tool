import { describe, expect, it } from 'vitest';
import {
  repeatPattern,
  defaultRepeat,
  reSpace,
  validateRepeat,
  type RepeatSpec,
} from '../src/lib/rhinestone-engine/studio3/repeat';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
const seed = defaultRepeat();
const run = (part: Partial<RepeatSpec> = {}) => repeatPattern({ ...seed, ...part });
const atom = { x: 0, y: 0, color: '#ffffff', ss: 'SS6', d: 2.54 };
describe('Studio 3 · återanvändbar mönsterdel', () => {
  it('keeps a single central motif in a V, with independently trimmed arms', () => {
    const recipe = { ...seed, route: 'neck' as const, width: 120, height: 45, count: 7, begin: 5, end: 12 };
    const result = repeatPattern(recipe);
    expect(result.anchors.filter((p) => Math.abs(p.x) < 1e-7)).toHaveLength(1);
    expect(result.anchors[3].angle).toBeCloseTo(0);
    expect(result.bad).toEqual([]);
    expect(result.dots).toHaveLength(7 * seed.master.length);
    expect(() => run({ ...recipe, count: 6 })).toThrow(/udda/);
    const reverse = run({ ...recipe, reverse: true });
    expect(reverse.anchors[0].x).toBeCloseTo(-result.anchors[0].x);
  });
  it('samples eight closed sectors with no duplicate endpoint and catches last-to-first clashes', () => {
    const ring = run({ master: [atom], route: 'ring', width: 68, count: 8, phase: 25 });
    expect(ring.anchors).toHaveLength(8);
    expect(ring.bad).toHaveLength(0);
    expect(Math.hypot(ring.dots[0].x, ring.dots[0].y)).toBeCloseTo(34);
    expect(ring.dots[0].x).toBeCloseTo(34 * Math.sin(Math.PI / 16));
    const tiny = run({ master: [atom], route: 'ring', width: 6, count: 8 });
    expect(tiny.bad).toContain(7);
    expect(tiny.bad).toContain(0);
    expect(tiny.seams.some(([i, j]) => i === 0 && j === 7)).toBe(true);
  });
  it('checks shifted corners on a 3 × 3 grid without mixing up copy order', () => {
    const spec = {
      master: [atom, { ...atom, x: 5 }],
      route: 'tile' as const,
      count: 3,
      rows: 3,
      width: 20,
      height: 10,
      stagger: 50,
      mirror: true,
    };
    const tile = run(spec);
    expect(tile.dots.length).toBe(18);
    expect(tile.anchors[3].x - tile.anchors[0].x).toBeCloseTo(10);
    expect(tile.dots[1].x - tile.dots[0].x).toBeCloseTo(5);
    expect(tile.dots[3].x - tile.dots[2].x).toBeCloseTo(-5);
    expect(tile.bad.length).toBe(0);
    expect(run({ ...spec, master: [atom, { ...atom, x: 10, y: 10 }], mirror: false }).seams).toContainEqual([
      0, 3,
    ]);
    const cut = run({ ...spec, detached: [2] });
    expect(cut.slots.includes(2)).toBe(false);
    expect(cut.dots.slice(0, 4)).toEqual(tile.dots.slice(0, 4));
  });
  it('keeps positions of principal stones when adding interstitial ones, and honours cell edits', () => {
    const base = { mode: 'board' as const, count: 3, rows: 3, width: 7, height: 7 };
    const added = run({ ...base, layout: 'infill' });
    const changed = run({ ...base, layout: 'alternate' });
    expect(added.dots.filter((d) => d.ss === seed.mix[0].ss)).toHaveLength(9);
    expect(added.dots).toHaveLength(13);
    expect(changed.dots).toHaveLength(9);
    expect(changed.dots[1].ss).toBe(seed.mix[1].ss);
    const board = run({ ...base, layout: 'checker', cells: [{ index: 3, ss: 'SS20', color: '#012345' }] });
    expect(board.dots[3]).toMatchObject({ ss: 'SS20', color: '#012345', d: 5.28 });
    expect(added.bad).toEqual([]);
  });
  it('rejects malformed and excessive recipes without evaluating untrusted data', () => {
    expect(() => validateRepeat(null)).toThrow();
    for (const patch of [
      { master: [{ ...atom, d: 0 }] },
      { master: [{ ...atom, color: 'red' }] },
      { guide: [atom] },
      { sizes: [] },
      { colors: [{ at: 25, color: '#ffffff' }] },
      { phase: NaN },
      { count: Infinity },
      { rows: -4 },
      { mix: [] },
      { cells: [{ index: -1 }] },
      { detached: [1, 1] },
    ])
      expect(() => validateRepeat({ ...seed, ...patch })).toThrow();
    expect(() => run({ route: 'tile', count: 100, rows: 80, master: Array(10).fill(atom) })).toThrow();
  });
});
describe('Studio 3 · fri stenrad', () => {
  it('adjusts independent stops and produces a five-size initial', () => {
    const wave = run({ mode: 'row', route: 'line', width: 180 });
    expect(wave.dots.map((d) => d.ss).filter((ss, i) => ss !== wave.dots[i - 1]?.ss)).toEqual([
      'SS6',
      'SS8',
      'SS10',
      'SS8',
      'SS6',
    ]);
    const letter = run({
      mode: 'row',
      route: 'guide',
      guide: [
        { x: 0, y: 0 },
        { x: 42, y: 94 },
        { x: 84, y: 0 },
      ],
      sizes: ['SS6', 'SS8', 'SS10', 'SS12', 'SS16'].map((ss, i) => ({ ss, at: i * 20 })),
      colors: [
        { at: 0, color: '#ff0000' },
        { at: 76, color: '#00ff00' },
      ],
      spaces: [
        { at: 0, gap: 1 },
        { at: 40, gap: 0 },
      ],
    });
    expect(new Set(letter.dots.map((d) => d.ss)).size).toBe(5);
    expect(letter.dots.at(-1)?.color).toBe('#00ff00');
    expect(letter.bad).toHaveLength(0);
  });
  it('keeps a single intentional crossing and reports withheld stones', () => {
    const result = run({
      mode: 'row',
      route: 'guide',
      guide: [
        { x: -15, y: -15 },
        { x: 15, y: 15 },
        { x: 15, y: -15 },
        { x: -15, y: 15 },
      ],
      crossing: true,
    });
    expect(result.dots.filter((d) => Math.hypot(d.x, d.y) < 0.01)).toHaveLength(1);
    expect(result.skipped).toBeGreaterThan(0);
    expect(result.bad).toEqual([]);
  });
  it('fans rows from one point and never creates too-close holes', () => {
    const result = run({ mode: 'row', route: 'line', width: 80, rows: 3, startSpread: 0, endSpread: 18 });
    expect(result.dots.filter((d) => d.x === 0)).toHaveLength(1);
    expect(Math.max(...result.dots.map((d) => d.y))).toBeGreaterThan(16);
    expect(result.bad.length).toBe(0);
  });
  it('allocates target and actual counts independently with deterministic scatter', () => {
    const spec = { mode: 'scatter' as const, count: 100, width: 120, height: 90, extra: 0 };
    const full = run(spec);
    expect(full.histogram).toEqual([70, 20, 10]);
    expect(full).toEqual(run(spec));
    const pitch = 4.39 + 0.51;
    const narrow = run({ ...spec, width: pitch * 19, height: pitch * 5 });
    expect(narrow.histogram).toEqual([67, 19, 9]);
    expect(narrow.dots.length).toEqual(95);
    expect(narrow.skipped).toBe(5);
    expect(narrow.bad).toHaveLength(0);
  });
  it('previews exactly 21 tight SS6 holes after enlargement without moving the source', () => {
    const input = Array.from({ length: 21 }, (_, i) => ({ ...atom, x: 3.1 * i }));
    const preview = reSpace(input, 'SS10');
    expect(preview.bad).toHaveLength(21);
    expect(preview.proposed).toHaveLength(21);
    expect(collisions(preview.proposed, 0.51)).toEqual([]);
    expect(input[0].d).toBe(2.54);
    expect(input[1].x).toBe(3.1);
    expect(preview.proposed[10].x).toBeCloseTo(input[10].x);
    expect(preview.maxMove).toBeGreaterThan(0);
  });
});
it('does not add size-dependent extra gaps at transitions to smaller stones', () => {
  const r = run({
    mode: 'row',
    route: 'line',
    width: 110,
    sizes: [
      { at: 0, ss: 'SS16' },
      { at: 50, ss: 'SS6' },
    ],
    spaces: [{ at: 0, gap: 1 }],
  });
  const i = r.dots.findIndex((v) => v.ss === 'SS6');
  const before = r.dots[i - 1],
    after = r.dots[i];
  const gap = after.x - before.x - (after.d + before.d) / 2;
  expect(gap).toBeCloseTo(1.51, 3);
  expect(r.bad).toHaveLength(0);
});
it('recognises closed custom guides so the seam receives just one copy', () => {
  const closed = run({
    route: 'guide',
    count: 4,
    master: [atom],
    guide: [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
      { x: 0, y: 50 },
      { x: 0, y: 0 },
    ],
  });
  expect(closed.anchors.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [50, 0],
    [50, 50],
    [0, 50],
  ]);
  expect(closed.bad).toEqual([]);
  const invalid = { ...seed, mode: 'scatter', mix: seed.mix.map((m) => ({ ...m, weight: 10 })) };
  expect(() => validateRepeat(invalid)).toThrow(/100/);
});
it('distributes 74 SS6 stones evenly on a 120 mm ring with a 2 mm extra edge gap including its closing seam', () => {
  const result = run({
    mode: 'row',
    route: 'ring',
    width: 120,
    sizes: [{ at: 0, ss: 'SS6' }],
    spaces: [
      { at: 0, gap: 2 },
      { at: 100, gap: 2 },
    ],
  });
  const gaps = result.dots.map((d, i, all) => {
    const q = all[(i + 1) % all.length];
    return Math.hypot(d.x - q.x, d.y - q.y) - (d.d + q.d) / 2;
  });
  expect(gaps.at(-1)!).toBeGreaterThanOrEqual(2.51 - 1e-8);
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-8);
  expect(gaps).toHaveLength(74);
});
it.each([true, false])('respects the closing gap on a traced ellipse with crossing=%s', (crossing) => {
  const guide = Array.from({ length: 241 }, (_, i) => ({
    x: 60 * Math.cos((Math.PI * i) / 120),
    y: 60 * Math.sin((Math.PI * i) / 120),
  }));
  const result = run({
    mode: 'row',
    route: 'guide',
    guide,
    crossing,
    width: 120,
    sizes: [{ at: 0, ss: 'SS6' }],
    spaces: [
      { at: 0, gap: 2 },
      { at: 100, gap: 2 },
    ],
  });
  expect(result.dots).toHaveLength(74);
  const first = result.dots[0],
    last = result.dots.at(-1)!;
  expect(Math.hypot(first.x - last.x, first.y - last.y) - first.d).toBeGreaterThanOrEqual(2.51 - 1e-8);
  const second = result.dots[1];
  expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeCloseTo(
    Math.hypot(first.x - second.x, first.y - second.y),
    3,
  );
});
it('checks the closing gap on reversed rings with variable stone sizes and spacing', () => {
  const r = run({
    mode: 'row',
    route: 'ring',
    width: 120,
    reverse: true,
    sizes: [
      { at: 0, ss: 'SS6' },
      { at: 60, ss: 'SS12' },
    ],
    spaces: [
      { at: 0, gap: 0 },
      { at: 100, gap: 4 },
    ],
  });
  const first = r.dots[0],
    last = r.dots.at(-1)!;
  expect(Math.hypot(first.x - last.x, first.y - last.y) - (first.d + last.d) / 2).toBeGreaterThanOrEqual(
    4.51 - 1e-8,
  );
  expect(r.bad).toEqual([]);
});
