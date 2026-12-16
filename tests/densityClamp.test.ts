import { describe, expect, it } from 'vitest';
import { clampCustomSpacing, createStoneGridTemplate, minimumCentreDistance } from '../src/lib/rhinestone-engine/index';

describe('a typed stone distance', () => {
  it('is never below what the stone allows, so the design does not go empty', () => {
    const minimum = minimumCentreDistance('SS6');
    expect(clampCustomSpacing('SS6', 1)).toBe(minimum);
    expect(clampCustomSpacing('SS6', undefined)).toBe(minimum);
    expect(clampCustomSpacing('SS6', 6)).toBe(6);
    const grid = createStoneGridTemplate({ id: 'g', name: 'g', stoneSize: 'SS6', columns: 5, rows: 3, densityPreset: 'custom', customSpacingMm: clampCustomSpacing('SS6', 2) });
    expect(grid.stones).toHaveLength(15);
  });
});
