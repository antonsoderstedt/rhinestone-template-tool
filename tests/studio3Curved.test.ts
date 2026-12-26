import { expect, it } from 'vitest';
import {
  flatPattern,
  defaultPattern,
  beads,
  validatePattern,
} from '../src/lib/rhinestone-engine/studio3/curved';
import { collisions, segmentDistance } from '../src/lib/rhinestone-engine/studio3';
import { patternFiles } from '../app/studio3/curved/files';
import { createProject, parseProject, gap } from '../app/studio3/project';

it('splits the measured heel and leaves a measured opening for the laces', () => {
  const draft = { ...defaultPattern, opening: 25, top: 225, bottom: 185, parts: 4 };
  const result = flatPattern(draft);
  expect(result.hi * 4).toBeCloseTo(200);
  expect(result.lo * 4).toBeCloseTo(160);
  expect(result.centres.length).toBeGreaterThan(3);
  expect(collisions(result.centres, gap)).toEqual([]);
  for (const dot of result.centres)
    for (const [i, p] of result.ring.entries()) {
      expect(segmentDistance(dot, p, result.ring[(i + 1) % result.ring.length])).toBeGreaterThanOrEqual(
        dot.d / 2 + draft.margin - 0.001,
      );
    }
  expect(parseProject(JSON.stringify({ ...createProject(), curved: draft })).curved).toEqual(draft);
});
it('retains the circumference, the wrap-around register, band and only round holes in the trial', () => {
  const draft = { ...defaultPattern, mode: 'brim' as const, parts: 5, rim: 570, overlap: 25 };
  const result = flatPattern(draft);
  expect(result.band).toBe(595);
  expect(result.lo * 5).toBeCloseTo(570);
  expect((result.hi - result.lo) * 5).toBeCloseTo(2 * Math.PI * draft.depth);
  const files = patternFiles(draft);
  const cuts = files.filter((f) => f.name.startsWith('Prov/'));
  expect(cuts).toHaveLength(5);
  for (const cut of cuts) {
    expect(cut.data.match(/<circle\b/g)).toHaveLength(result.centres.length);
    expect(cut.data).not.toMatch(/<(path|polygon|text|rect)\b/);
  }
  expect(files.find((f) => f.name.includes('del-5'))?.data).toContain('5 → 1');
});
it('keeps angular components and bead grids entirely out of the cut path', () => {
  const draft = { ...defaultPattern, grid: 'AB.A\n.ABC' };
  expect(beads(draft).counts).toEqual([3, 2, 1, 0]);
  for (const mode of ['beads', 'mirror', 'scale'] as const) {
    const files = patternFiles({ ...draft, mode });
    expect(files.some((f) => f.name.startsWith('Prov/'))).toBe(false);
    expect(files[0].data).toContain('EJ SKÄRFIL');
    expect(files[0].data).not.toContain('<circle');
  }
});
it('rejects invalid dimensions, ragged grids and imported markup', () => {
  for (const patch of [
    { grid: 'AB\nA' },
    { opening: 999 },
    { parts: 2.2 },
    { mode: 'print' },
    { colors: ['<script>', '#ffffff', '#ffffff', '#ffffff'] },
  ]) {
    expect(() => validatePattern({ ...defaultPattern, ...patch })).toThrow();
  }
});
