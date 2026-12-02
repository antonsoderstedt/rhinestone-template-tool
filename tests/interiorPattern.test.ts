import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { importSvgArtwork } from '../src/lib/rhinestone-engine/svg/svgImport';
import { createArtworkTemplate } from '../src/lib/rhinestone-engine/artwork/artworkTemplate';
import { INTERIOR_PATTERNS, type InteriorPattern } from '../src/lib/rhinestone-engine/artwork/interiorPattern';
import { checkExportReadiness } from '../src/lib/rhinestone-engine/index';
import { getMinimumCenterDistance, getRecommendedHoleDiameter } from '../src/lib/rhinestone-engine/profiles/materialProfiles';

const shapes = importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', 'smooch-lips.svg'), 'utf8')).shapes;
const make = (interiorPattern: InteriorPattern, patternSeed?: number, look: 'solid' | 'rows' = 'solid') =>
  createArtworkTemplate({ id: 'p', name: 'p', shapes, stoneSize: 'SS10', look, widthMm: 120, interiorPattern, patternSeed });
const minC = getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2);
const centres = (r: ReturnType<typeof make>) => r.template.stones.map((s) => s.center);

describe('pattern fills for the inside of a big area', () => {
  for (const pattern of INTERIOR_PATTERNS) {
    it(`${pattern}: stones are made, none closer than the material allows, and the design is export-ready and free of overlaps`, () => {
      const r = make(pattern);
      expect(r.template.stones.length).toBeGreaterThan(50);
      const c = centres(r);
      let min = Infinity;
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) min = Math.min(min, Math.hypot(c[i]!.x - c[j]!.x, c[i]!.y - c[j]!.y));
      expect(min).toBeGreaterThanOrEqual(minC - 1e-6);
      expect(checkExportReadiness(r.template).issues.filter((i) => ['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP'].includes(i.code))).toEqual([]);
    });
    it(`${pattern}: the same input gives the same stones`, () => {
      expect(JSON.stringify(make(pattern, 7).template.stones)).toBe(JSON.stringify(make(pattern, 7).template.stones));
    });
  }

  it('the patterns look different from the ring fill and from each other', () => {
    const keys = INTERIOR_PATTERNS.map((p) => JSON.stringify(centres(make(p))));
    expect(new Set(keys).size).toBe(INTERIOR_PATTERNS.length);
  });

  it('a pattern fill keeps the edge row and puts the pattern stones inside it', () => {
    const r = make('square');
    const stones = r.template.stones;
    expect(stones.some((s) => s.metadata?.placement === 'edge')).toBe(true);
    expect(stones.some((s) => s.metadata?.placement === 'fill')).toBe(true);
    expect(r.template.metadata?.interiorPattern).toBe('square');
  });

  it('a different seed gives a different scatter, and the seed does not matter for a lattice', () => {
    expect(JSON.stringify(centres(make('scatter', 1)))).not.toBe(JSON.stringify(centres(make('scatter', 2))));
    expect(JSON.stringify(centres(make('hex', 1)))).toBe(JSON.stringify(centres(make('hex', 2))));
  });

  it('is ignored for the other looks', () => {
    expect(JSON.stringify(centres(make('hex', 1, 'rows')))).toBe(JSON.stringify(centres(make('rows', 1, 'rows'))));
  });
});
