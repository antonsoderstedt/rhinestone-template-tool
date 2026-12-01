import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildArtworkLayers, chooseArtworkSize, importSvgArtwork, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

// the artwork tests build layers of several fixtures: about 1 s here, over 5 s on a busy CI machine
vi.setConfig({ testTimeout: 30_000 });

const layersOf = (name: string) => buildArtworkLayers(importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', name), 'utf8')).shapes, { widthMm: 100 }).layers;

describe('the size an uploaded artwork is given (ADR 0075)', () => {
  it('artwork with plenty of room keeps the default 100 mm on its longer side, with its own proportions', () => {
    const heart = chooseArtworkSize(layersOf('synthetic/heart.svg'), { stoneSize: 'SS10' })!;
    expect(heart).toMatchObject({ widthMm: 100, stoneSize: 'SS10', reason: 'default' });
    expect(heart.heightMm).toBeCloseTo(88.6, 1);
    const lips = chooseArtworkSize(layersOf('smooch-lips.svg'), { stoneSize: 'SS6' })!;
    expect(lips.heightMm).toBe(100);
    expect(lips.widthMm).toBeCloseTo(90.7, 1);
  });

  it('a script wordmark is made bigger so its strokes are wider than a stone: the smaller the stone, the smaller the size', () => {
    const ss6 = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS6' })!;
    const ss10 = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS10' })!;
    // measured: 170 and 230 mm (the old advice said about 164 and 221)
    expect(ss6).toMatchObject({ stoneSize: 'SS6', reason: 'grown' });
    expect(ss6.widthMm).toBeGreaterThan(100);
    expect(ss10.widthMm).toBeGreaterThan(ss6.widthMm);
    // the proportions are kept
    expect(ss6.widthMm / ss6.heightMm).toBeCloseTo(ss10.widthMm / ss10.heightMm, 1);
  });

  it('a stone that cannot keep the detail on the mat gives way to a smaller one that can', () => {
    const big = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS16' })!;
    expect(big.reason).toBe('smaller-stone');
    expect(['SS6', 'SS8', 'SS10', 'SS12'] as StoneSizeId[]).toContain(big.stoneSize);
    expect(Math.max(big.widthMm, big.heightMm)).toBeLessThanOrEqual(280);
  });

  it('never goes over what the mat takes, and says so when the detail is still lost', () => {
    const tight = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS6', maxLongestSideMm: 120 })!;
    expect(tight.reason).toBe('limit');
    expect(tight.widthMm).toBe(120);
    expect(tight.stoneSize).toBe('SS6');
  });

  it('the default size can be asked for, and an empty artwork gives nothing', () => {
    expect(chooseArtworkSize(layersOf('synthetic/heart.svg'), { stoneSize: 'SS10', defaultLongestSideMm: 60 })!.widthMm).toBe(60);
    expect(chooseArtworkSize([], { stoneSize: 'SS10' })).toBeNull();
  });

  it('is deterministic', () => {
    const a = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS10' });
    const b = chooseArtworkSize(layersOf('smooch-wordmark.svg'), { stoneSize: 'SS10' });
    expect(a).toEqual(b);
  });
});
