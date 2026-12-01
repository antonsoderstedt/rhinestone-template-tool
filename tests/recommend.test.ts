import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildArtworkLayers, chooseArtworkSize, defaultEdgeStoneSize, importSvgArtwork, recommendSetup, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

// each test builds layers of several fixtures (about 1 s here, over 5 s on a busy CI machine)
vi.setConfig({ testTimeout: 30_000 });

/** The layers at the size the tool would make them (as the upload does). */
function setupFor(file: string, stoneSize: StoneSizeId) {
  const shapes = importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', file), 'utf8')).shapes;
  const size = chooseArtworkSize(buildArtworkLayers(shapes, { widthMm: 100 }).layers, { stoneSize })!;
  return { size, setup: recommendSetup(buildArtworkLayers(shapes, { widthMm: size.widthMm }).layers, { stoneSize: size.stoneSize }) };
}

describe('the setup the tool picks for an uploaded artwork (ADR 0077)', () => {
  it('artwork with wide areas gets large stones inside and small ones along the edge', () => {
    for (const file of ['synthetic/heart.svg', 'smooch-lips.svg', 'synthetic/badge-two-colours.svg']) {
      expect(setupFor(file, 'SS10').setup, file).toEqual({ look: 'solid', edgeStoneSize: 'SS6', reason: 'two-sizes' });
    }
    // the edge stone is two steps down, as far as there is
    expect(setupFor('smooch-lips.svg', 'SS16').setup!.edgeStoneSize).toBe('SS10');
    expect(setupFor('smooch-lips.svg', 'SS8').setup!.edgeStoneSize).toBe('SS6');
  });

  it('script and other strokes with no room for a cluster get an ordinary fill: small stones would do the whole job anyway', () => {
    expect(setupFor('smooch-wordmark.svg', 'SS10').setup).toEqual({ look: 'solid', edgeStoneSize: null, reason: 'fill' });
    expect(setupFor('synthetic/thin-letters.svg', 'SS10').setup!.reason).toBe('fill');
    expect(setupFor('synthetic/nested-rings.svg', 'SS10').setup!.reason).toBe('fill');
  });

  it('the smallest stone has nothing smaller to turn to: an ordinary fill', () => {
    expect(setupFor('synthetic/heart.svg', 'SS6').setup).toEqual({ look: 'solid', edgeStoneSize: null, reason: 'fill' });
    expect(defaultEdgeStoneSize('SS6')).toBeNull();
    expect(defaultEdgeStoneSize('SS8')).toBe('SS6');
    expect(defaultEdgeStoneSize('SS10')).toBe('SS6');
    expect(defaultEdgeStoneSize('SS12')).toBe('SS8');
    expect(defaultEdgeStoneSize('SS20')).toBe('SS12');
  });

  it('artwork that is nearly all thinner than the smallest stone gets its outline only', () => {
    // a script wordmark made far too small for SS6 (the mat limit stops it growing): most of it is thinner than a stone
    const shapes = importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork/smooch-wordmark.svg'), 'utf8')).shapes;
    const tiny = recommendSetup(buildArtworkLayers(shapes, { widthMm: 40 }).layers, { stoneSize: 'SS6' });
    expect(tiny).toEqual({ look: 'outline', edgeStoneSize: null, reason: 'outline' });
  });

  it('an artwork with nothing to fill gives nothing, and the answer is the same every time', () => {
    expect(recommendSetup([], { stoneSize: 'SS10' })).toBeNull();
    expect(setupFor('smooch-lips.svg', 'SS10')).toEqual(setupFor('smooch-lips.svg', 'SS10'));
  });
});
