import { describe, expect, it } from 'vitest';
import { checkDesign, designGroup, needsSizeReview } from '../src/lib/library/designQuality';
import type { CompactDesign } from '../src/lib/rhinestone-engine/templateImport/compactDesign';

function pair(distance: number, diameter = 343): CompactDesign {
  return { v: 1, w: 12, h: 5, c: [], s: [200, 200, 343, -1, 200 + distance, 200, diameter, -1] };
}

describe('Library quality hints', () => {
  it('uses physical hole bounds including mixed radii and respects unknown diameters', () => {
    const mixed = checkDesign(pair(600, 254));
    expect(mixed.widthMm).toBeCloseTo(8.985);
    expect(mixed.heightMm).toBeCloseTo(3.43);
    expect(designGroup(mixed)).toBe('original');
    const odd = checkDesign(pair(600, 120));
    expect(odd.unknownHoles).toBe(1);
    expect(designGroup(odd)).toBe('review');
  });
  it('rehearses the exported wider copy without changing the source', () => {
    const source = pair(370);
    const result = checkDesign(source);
    expect(source).toEqual(pair(370));
    expect(result.tight).toBe(1);
    expect(result.overlaps).toBe(0);
    expect(result.copy?.widthMm).toBeCloseTo(3.43 * 2 + result.minGapMm + 0.003);
    expect(result.copy?.heightMm).toBeCloseTo(3.43);
    expect(designGroup(result)).toBe('copy');
    expect(checkDesign(source)).toEqual(result);
  });
  it('separates excessive enlargements, one-metre cases and stale audits', () => {
    const close = checkDesign(pair(20));
    expect(close.overlaps).toBe(1);
    expect(designGroup(close)).toBe('review');
    expect(needsSizeReview(100, { widthMm: 125.1, heightMm: 25 })).toBe(true);
    expect(needsSizeReview(100, { widthMm: 100, heightMm: 1001 })).toBe(true);
    expect(designGroup()).toBe('unchecked');
    expect(designGroup({ ...close, minGapMm: 0.01 })).toBe('unchecked');
  });
  it('refuses truncated data and duplicate holes lost by SVG reimport', () => {
    expect(() => checkDesign({ ...pair(400), s: [22] })).toThrow();
    expect(() => checkDesign(pair(0))).toThrow();
  });
});
