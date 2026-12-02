/**
 * A small test patch: a few rows of stones with the same hole size and the same tight spacing as the design, to cut
 * first on a scrap of material. If the patch cuts cleanly and the stones sit well, the real design will too; if not,
 * only a few centimetres of flock were wasted.
 *
 * Pure.
 */

import { createRhinestoneTemplate, getMinimumCenterDistance, type RhinestoneTemplate, type Stone } from '@/src/lib/rhinestone-engine/index';

export const TEST_PATCH_COLUMNS = 5;
export const TEST_PATCH_ROWS = 5;

/** The spacing and hole size the patch copies from a design, or null when there is nothing to copy. */
type PatchStone = { center: { x: number; y: number }; holeDiameterMm: number; stoneSize: string };

/** The sizes in a design, most stones first (the larger first on a tie). */
export function sizesByCount(stones: ReadonlyArray<PatchStone>): string[] {
  const counts = new Map<string, number>();
  for (const s of stones) counts.set(s.stoneSize, (counts.get(s.stoneSize) ?? 0) + 1);
  const holeOf = (size: string) => stones.find((s) => s.stoneSize === size)!.holeDiameterMm;
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || holeOf(b) - holeOf(a));
}

export function measureForTestPatch(
  stones: ReadonlyArray<PatchStone>,
  /** The size to measure; default: the size with most stones (the larger on a tie): a patch is one size, with the spacing of that size's stones. */
  size?: string,
): { holeDiameterMm: number; pitchMm: number; stoneSize: string } | null {
  if (stones.length === 0) return null;
  const stoneSize = size ?? sizesByCount(stones)[0]!;
  stones = stones.filter((s) => s.stoneSize === stoneSize);
  if (stones.length === 0) return null;
  const holes = stones.map((s) => s.holeDiameterMm).sort((a, b) => a - b);
  const holeDiameterMm = holes[Math.floor(holes.length / 2)]!;

  // Distance from each stone to its nearest neighbour (a sample of the design is enough). The tight spots are what a test
  // should prove, so take the 10th percentile rather than the typical distance.
  const step = Math.max(1, Math.floor(stones.length / 300));
  const nearest: number[] = [];
  for (let i = 0; i < stones.length; i += step) {
    let best = Infinity;
    for (let j = 0; j < stones.length; j++) {
      if (j === i) continue;
      const d = Math.hypot(stones[i]!.center.x - stones[j]!.center.x, stones[i]!.center.y - stones[j]!.center.y);
      if (d < best) best = d;
    }
    if (Number.isFinite(best)) nearest.push(best);
  }
  const floor = getMinimumCenterDistance(holeDiameterMm / 2, holeDiameterMm / 2);
  nearest.sort((a, b) => a - b);
  const tight = nearest.length > 0 ? nearest[Math.floor(nearest.length * 0.1)]! : floor * 1.2;
  return { holeDiameterMm, pitchMm: Math.round(Math.max(tight, floor) * 1000) / 1000, stoneSize };
}

/** Free space between the blocks of a patch that has one block per stone size (mm): far more than the largest cutting distance. */
export const TEST_PATCH_BLOCK_GAP_MM = 12;

function patchBlock(measured: { holeDiameterMm: number; pitchMm: number; stoneSize: string }, originX: number, prefix: string): Stone[] {
  const block: Stone[] = [];
  for (let row = 0; row < TEST_PATCH_ROWS; row++) {
    for (let col = 0; col < TEST_PATCH_COLUMNS; col++) {
      block.push({
        id: `${prefix}-${row * TEST_PATCH_COLUMNS + col + 1}`,
        center: { x: originX + col * measured.pitchMm, y: 10 + row * measured.pitchMm },
        stoneSize: measured.stoneSize as Stone['stoneSize'],
        holeDiameterMm: measured.holeDiameterMm,
        metadata: { testPatch: true },
      });
    }
  }
  return block;
}

/** One 5 x 5 block of the design's most common size. */
export function buildTestPatch(stones: ReadonlyArray<PatchStone>): RhinestoneTemplate | null {
  const measured = measureForTestPatch(stones);
  if (!measured) return null;
  return createRhinestoneTemplate({ id: 'test-patch', name: 'Test patch', stones: patchBlock(measured, 10, 'patch'), metadata: { generatedBy: 'testPatch', spacingMm: measured.pitchMm } });
}

/**
 * A block for every stone size in the design, side by side with free space between them, each with that size's own hole and tight spacing. A design with one size gives
 * the same patch as `buildTestPatch`.
 */
export function buildTestPatchForEachSize(stones: ReadonlyArray<PatchStone>): RhinestoneTemplate | null {
  const sizes = stones.length === 0 ? [] : sizesByCount(stones);
  if (sizes.length <= 1) return buildTestPatch(stones);
  const all: Stone[] = [];
  let originX = 10;
  const spacing: string[] = [];
  for (const size of sizes) {
    const measured = measureForTestPatch(stones, size)!;
    all.push(...patchBlock(measured, originX, `patch-${size}`));
    spacing.push(`${size}:${measured.pitchMm}`);
    originX += (TEST_PATCH_COLUMNS - 1) * measured.pitchMm + measured.holeDiameterMm + TEST_PATCH_BLOCK_GAP_MM;
  }
  return createRhinestoneTemplate({ id: 'test-patch', name: 'Test patch', stones: all, metadata: { generatedBy: 'testPatch', spacingMmBySize: spacing.join(',') } });
}
