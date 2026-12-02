import { describe, expect, it } from 'vitest';
import { TEST_PATCH_COLUMNS, TEST_PATCH_ROWS, buildTestPatch, measureForTestPatch } from '../app/editor/testPatch';
import { checkExportReadiness, createOutlineTextTemplateAsync, getMinimumCenterDistance } from '../src/lib/rhinestone-engine/index';

const stone = (x: number, y: number, hole = 3.43) => ({ center: { x, y }, holeDiameterMm: hole, stoneSize: 'SS10' });

describe('test patch', () => {
  it('has nothing to copy from an empty design', () => {
    expect(measureForTestPatch([])).toBeNull();
    expect(buildTestPatch([])).toBeNull();
  });

  it('copies the hole size and the tight spacing of the design', () => {
    // A row 5 mm apart with a few pairs 4.3 mm apart: the tight spots decide the pitch.
    const row = Array.from({ length: 20 }, (_, i) => stone(10 + i * 5, 10));
    const tight = [stone(10, 30), stone(14.3, 30), stone(30, 30), stone(34.3, 30)];
    const measured = measureForTestPatch([...row, ...tight])!;
    expect(measured.holeDiameterMm).toBeCloseTo(3.43);
    expect(measured.pitchMm).toBeGreaterThanOrEqual(getMinimumCenterDistance(1.715, 1.715));
    expect(measured.pitchMm).toBeLessThan(5);
  });

  it('a design with two stone sizes is tested with the size that has most stones, at the spacing of those stones', () => {
    const small = (x: number, y: number) => ({ center: { x, y }, holeDiameterMm: 2.54, stoneSize: 'SS6' });
    // 12 small stones 3.5 mm apart, and 3 large ones far apart that must not set the spacing
    const stones = [...Array.from({ length: 12 }, (_, i) => small(10 + i * 3.5, 10)), stone(10, 50), stone(30, 50), stone(50, 50)];
    const measured = measureForTestPatch(stones)!;
    expect(measured.stoneSize).toBe('SS6');
    expect(measured.holeDiameterMm).toBeCloseTo(2.54);
    expect(measured.pitchMm).toBeLessThan(4);
    // on a tie the larger stone is chosen
    const tie = [small(0, 0), small(4, 0), stone(0, 20), stone(5, 20)];
    expect(measureForTestPatch(tie)!.stoneSize).toBe('SS10');
  });

  it('never goes below what the material can be cut at, whatever the design does', () => {
    const crowded = [stone(0, 0), stone(1, 0), stone(2, 0), stone(3, 0)];
    const measured = measureForTestPatch(crowded)!;
    expect(measured.pitchMm).toBeGreaterThanOrEqual(getMinimumCenterDistance(1.715, 1.715));
  });

  it('makes a 5 x 5 grid that can be cut', () => {
    const patch = buildTestPatch(Array.from({ length: 30 }, (_, i) => stone(10 + (i % 6) * 5, 10 + Math.floor(i / 6) * 5)))!;
    expect(patch.stones).toHaveLength(TEST_PATCH_COLUMNS * TEST_PATCH_ROWS);
    const bad = checkExportReadiness(patch).issues.filter((i) => ['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP'].includes(i.code));
    expect(bad).toEqual([]);
  });

  it('works from a real generated design', async () => {
    const design = await createOutlineTextTemplateAsync({ id: 'd', name: 'd', text: 'Mia', stoneSize: 'SS10', fontId: 'archivo-black', fontSizeMm: 45 });
    const patch = buildTestPatch(design.stones)!;
    expect(patch.stones).toHaveLength(25);
    expect(patch.stones[0]!.holeDiameterMm).toBeCloseTo(design.stones[0]!.holeDiameterMm, 2);
  });
});

describe('test patch for each stone size (plan phase 4)', () => {
  const small = (x: number, y: number) => ({ center: { x, y }, holeDiameterMm: 2.54, stoneSize: 'SS6' });
  const mixed = [...Array.from({ length: 12 }, (_, i) => small(10 + i * 3.5, 10)), ...Array.from({ length: 8 }, (_, i) => stone(10 + i * 5, 40))];

  it('one design with two sizes gives a block for each, with that size\'s own hole and spacing', async () => {
    const { buildTestPatchForEachSize } = await import('../app/editor/testPatch');
    const patch = buildTestPatchForEachSize(mixed)!;
    expect(patch.stones).toHaveLength(2 * TEST_PATCH_COLUMNS * TEST_PATCH_ROWS);
    const ss6 = patch.stones.filter((s) => s.stoneSize === 'SS6');
    const ss10 = patch.stones.filter((s) => s.stoneSize === 'SS10');
    expect(ss6).toHaveLength(25);
    expect(ss10).toHaveLength(25);
    expect(ss6[0]!.holeDiameterMm).toBeCloseTo(2.54);
    expect(ss10[0]!.holeDiameterMm).toBeCloseTo(3.43);
    // the blocks are side by side and apart
    const right = (list: typeof ss6) => Math.max(...list.map((s) => s.center.x));
    const left = (list: typeof ss6) => Math.min(...list.map((s) => s.center.x));
    expect(left(ss10) - right(ss6)).toBeGreaterThan(10);
  });

  it('can be cut: no overlap or collision between or inside the blocks', async () => {
    const { buildTestPatchForEachSize } = await import('../app/editor/testPatch');
    const patch = buildTestPatchForEachSize(mixed)!;
    const bad = checkExportReadiness(patch).issues.filter((i) => ['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP'].includes(i.code));
    expect(bad).toEqual([]);
  });

  it('a design with one size gives the same patch as before, and is deterministic', async () => {
    const { buildTestPatchForEachSize } = await import('../app/editor/testPatch');
    const one = Array.from({ length: 30 }, (_, i) => stone(10 + (i % 6) * 5, 10 + Math.floor(i / 6) * 5));
    expect(buildTestPatchForEachSize(one)).toEqual(buildTestPatch(one));
    expect(buildTestPatchForEachSize(mixed)).toEqual(buildTestPatchForEachSize(mixed));
    expect(buildTestPatchForEachSize([])).toBeNull();
  });
});
