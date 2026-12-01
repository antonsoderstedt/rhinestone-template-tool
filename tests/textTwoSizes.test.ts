import { describe, expect, it, vi } from 'vitest';
import { checkExportReadiness, createOutlineTextTemplateAsync, getMinimumCenterDistance, parseRhinestoneProject, serializeRhinestoneProject, type RhinestoneProjectFile, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

vi.setConfig({ testTimeout: 60_000 });

const make = (over: { stoneSize?: StoneSizeId; edgeStoneSize?: StoneSizeId; outlineTextStyle?: 'outline' | 'filled-typography'; fontSizeMm?: number } = {}) =>
  createOutlineTextTemplateAsync({ id: 't', name: 't', text: 'SMOOCH', stoneSize: over.stoneSize ?? 'SS10', edgeStoneSize: over.edgeStoneSize, fontId: 'archivo-black', fontSizeMm: over.fontSizeMm ?? 120, outlineTextStyle: over.outlineTextStyle ?? 'filled-typography' });

describe('filled letters with two stone sizes (ADR 0076, plan 1.3)', () => {
  it('small stones along the edge and large ones in the thick strokes, each with the hole of its size, none too close', async () => {
    const t = await make({ edgeStoneSize: 'SS6' });
    const sizes = new Set(t.stones.map((s) => s.stoneSize));
    expect(sizes).toEqual(new Set(['SS6', 'SS10']));
    // measured: the outline of the letters is all small stones
    const outline = t.stones.filter((s) => s.metadata?.['collisionSource'] === 'outline');
    expect(outline.length).toBeGreaterThan(40);
    expect(outline.every((s) => s.stoneSize === 'SS6')).toBe(true);
    expect(t.metadata?.['edgeStoneSize']).toBe('SS6');
    for (let i = 0; i < t.stones.length; i++) {
      for (let j = i + 1; j < t.stones.length; j++) {
        const a = t.stones[i]!;
        const b = t.stones[j]!;
        expect(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y)).toBeGreaterThanOrEqual(getMinimumCenterDistance(a.holeDiameterMm / 2, b.holeDiameterMm / 2) - 1e-6);
      }
    }
    expect(checkExportReadiness(t).issues.filter((i) => i.code.startsWith('STONE_'))).toEqual([]);
  });

  it('is left out for outline text, and when the edge stone is not smaller', async () => {
    const key = (t: Awaited<ReturnType<typeof make>>) => JSON.stringify(t.stones.map((s) => [s.stoneSize, s.center]));
    const plain = await make();
    expect(key(await make({ edgeStoneSize: 'SS10' }))).toBe(key(plain));
    expect(key(await make({ edgeStoneSize: 'SS12' }))).toBe(key(plain));
    const outlineOnly = await make({ outlineTextStyle: 'outline' });
    expect(key(await make({ outlineTextStyle: 'outline', edgeStoneSize: 'SS6' }))).toBe(key(outlineOnly));
    expect(new Set(plain.stones.map((s) => s.stoneSize))).toEqual(new Set(['SS10']));
  });

  it('is the saved state of the text tool: kept, null stays null, an unknown size is refused', () => {
    const base = { schemaVersion: 1 as const, savedAt: '2026-12-01T10:00:00.000Z', projectName: 'Text two sizes' };
    const state = (extra: Record<string, unknown>) => JSON.stringify({ ...base, generatorState: {
      generatorId: 'outline-text', text: 'HI', stoneSize: 'SS12', fontId: 'archivo-black', fontSizeMm: 40, targetWidthMm: null, targetHeightMm: null, preserveAspectRatio: true, align: 'left',
      letterSpacingMm: 0, lineSpacingMm: 10, coverageMode: 'outline-fill', fillMode: 'outline-fill', fillPattern: 'offset-grid', placementPattern: 'default', densityPreset: 'standard', customSpacingMm: 4,
      includeGuideBox: false, includeLabels: false, paddingMm: 5, ...extra } });
    expect(parseRhinestoneProject(state({ edgeStoneSize: 'SS6' })).generatorState).toMatchObject({ edgeStoneSize: 'SS6' });
    expect(parseRhinestoneProject(state({ edgeStoneSize: null })).generatorState).toMatchObject({ edgeStoneSize: null });
    expect((parseRhinestoneProject(state({})).generatorState as { edgeStoneSize?: unknown }).edgeStoneSize).toBeUndefined();
    expect(() => parseRhinestoneProject(state({ edgeStoneSize: 'SS99' }))).toThrow(/edgeStoneSize/);
    const roundTrip = parseRhinestoneProject(serializeRhinestoneProject(parseRhinestoneProject(state({ edgeStoneSize: 'SS6' })) as RhinestoneProjectFile));
    expect(roundTrip.generatorState).toMatchObject({ edgeStoneSize: 'SS6' });
  });
});
