import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { STONE_SIZES_SMALL_TO_LARGE, buildArtworkLayers, checkExportReadiness, chooseArtworkSize, createArtworkTemplate, defaultEdgeStoneSize, importSvgArtwork, recommendSetup, type DensityPreset } from '../src/lib/rhinestone-engine/index';

vi.setConfig({ testTimeout: 120_000 });

const shapesOf = (name: string) => importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', name), 'utf8')).shapes;
const NOT_CUTTABLE = ['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP'];

describe('what the tool does without being told anything is always cuttable (plan 1.5)', () => {
  // The upload picks the size, the stone and the setup itself (ADR 0075, 0077): for every stone size and every density the result has no stone that cannot be cut.
  const densities: DensityPreset[] = ['dense', 'standard', 'airy'];
  for (const file of ['smooch-lips.svg', 'smooch-wordmark.svg', 'synthetic/heart.svg']) {
    it(`${file}: every stone size at every density gives a layout with no stone too close to another`, () => {
      const shapes = shapesOf(file);
      for (const stoneSize of STONE_SIZES_SMALL_TO_LARGE) {
        const size = chooseArtworkSize(buildArtworkLayers(shapes, { widthMm: 100 }).layers, { stoneSize })!;
        const setup = recommendSetup(buildArtworkLayers(shapes, { widthMm: size.widthMm }).layers, { stoneSize: size.stoneSize })!;
        for (const densityPreset of densities) {
          const result = createArtworkTemplate({ id: 'd', name: 'd', shapes, stoneSize: size.stoneSize, look: setup.look, edgeStoneSize: setup.edgeStoneSize ?? undefined, widthMm: size.widthMm, densityPreset });
          const codes = checkExportReadiness(result.template).issues.map((i) => i.code).filter((c) => NOT_CUTTABLE.includes(c));
          expect(codes, `${file} ${stoneSize} -> ${size.stoneSize} ${setup.reason} ${densityPreset}`).toEqual([]);
          expect(result.template.stones.length, `${file} ${stoneSize} ${densityPreset}`).toBeGreaterThan(10);
        }
      }
    });
  }

  it('the edge stone chosen for every stone size is smaller than the stone, or there is none', () => {
    for (const stoneSize of STONE_SIZES_SMALL_TO_LARGE) {
      const edge = defaultEdgeStoneSize(stoneSize);
      if (edge === null) expect(stoneSize).toBe('SS6');
      else expect(STONE_SIZES_SMALL_TO_LARGE.indexOf(edge)).toBeLessThan(STONE_SIZES_SMALL_TO_LARGE.indexOf(stoneSize));
    }
  });
});
