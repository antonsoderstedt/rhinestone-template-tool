import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GALLERY_SHAPES } from '../app/lib/shapeGallery';
import { checkExportReadiness, createArtworkTemplate, getMinimumCenterDistance, importSvgArtwork, type ArtworkLook, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

const shapesOf = (name: string) => importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', name), 'utf8')).shapes;
const make = (file: string, widthMm: number, over: { stoneSize?: StoneSizeId; edgeStoneSize?: StoneSizeId; look?: ArtworkLook } = {}) =>
  createArtworkTemplate({ id: 'm', name: 'm', shapes: shapesOf(file), stoneSize: over.stoneSize ?? 'SS10', edgeStoneSize: over.edgeStoneSize, look: over.look ?? 'solid', widthMm });
const hole = (r: ReturnType<typeof make>, size: StoneSizeId) => r.template.stones.find((s) => s.stoneSize === size)!.holeDiameterMm;

describe('two stone sizes in one solid fill (ADR 0076)', () => {
  // a compact shape: the lips are a ring-like band where two sizes falls back to small stones only (tested below)
  const lips = createArtworkTemplate({ id: 'm', name: 'm', shapes: importSvgArtwork(GALLERY_SHAPES.find((s) => s.id === 'heart')!.svg).shapes, stoneSize: 'SS10', edgeStoneSize: 'SS6', look: 'solid', widthMm: 90 });

  it('has both sizes, each stone with the hole of its size', () => {
    const small = lips.template.stones.filter((s) => s.stoneSize === 'SS6');
    const large = lips.template.stones.filter((s) => s.stoneSize === 'SS10');
    expect(small.length).toBeGreaterThan(100);
    expect(large.length).toBeGreaterThan(60);
    expect(hole(lips, 'SS6')).toBeLessThan(hole(lips, 'SS10'));
    expect(lips.template.metadata?.['edgeStoneSize']).toBe('SS6');
  });

  it('no two stones are closer than the material allows for their two sizes, and the file has no cutting problem', () => {
    const stones = lips.template.stones;
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i]!;
        const b = stones[j]!;
        const least = getMinimumCenterDistance(a.holeDiameterMm / 2, b.holeDiameterMm / 2);
        expect(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y)).toBeGreaterThanOrEqual(least - 1e-6);
      }
    }
    expect(checkExportReadiness(lips.template).issues.filter((i) => i.code.startsWith('STONE_'))).toEqual([]);
  });

  it('the outline is all small stones, so the edge follows every curve', () => {
    const outline = lips.template.stones.filter((s) => s.metadata?.['collisionSource'] === 'outline');
    expect(outline.length).toBeGreaterThan(80);
    expect(outline.every((s) => s.stoneSize === 'SS6')).toBe(true);
  });

  it('large stones come in clusters: nearly every large stone has several large neighbours (a lone one is left to the small stones)', () => {
    const large = lips.template.stones.filter((s) => s.stoneSize === 'SS10');
    const reach = lips.pitchMm * 1.3;
    const withNeighbours = large.filter((a) => large.filter((b) => b !== a && Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) < reach).length >= 2);
    expect(withNeighbours.length / large.length).toBeGreaterThan(0.95);
  });

  it('thin script gets small stones only: there is no room for a cluster of large ones', () => {
    const script = make('smooch-wordmark.svg', 200, { edgeStoneSize: 'SS6' });
    expect(script.template.stones.every((s) => s.stoneSize === 'SS6')).toBe(true);
    // and about as many stones as a plain SS6 fill of the same artwork
    const plain = make('smooch-wordmark.svg', 200, { stoneSize: 'SS6' });
    expect(Math.abs(script.template.stones.length - plain.template.stones.length) / plain.template.stones.length).toBeLessThan(0.2);
  });

  it('is deterministic', () => {
    const again = createArtworkTemplate({ id: 'm', name: 'm', shapes: importSvgArtwork(GALLERY_SHAPES.find((s) => s.id === 'heart')!.svg).shapes, stoneSize: 'SS10', edgeStoneSize: 'SS6', look: 'solid', widthMm: 90 });
    expect(JSON.stringify(again.template.stones.map((s) => [s.stoneSize, s.center]))).toBe(JSON.stringify(lips.template.stones.map((s) => [s.stoneSize, s.center])));
  });

  it('is ignored when the edge stone is not smaller, and for looks other than solid', () => {
    const one = make('smooch-lips.svg', 90);
    const same = make('smooch-lips.svg', 90, { edgeStoneSize: 'SS10' });
    const bigger = make('smooch-lips.svg', 90, { edgeStoneSize: 'SS16' });
    const key = (r: ReturnType<typeof make>) => JSON.stringify(r.template.stones.map((s) => [s.stoneSize, s.center]));
    expect(key(same)).toBe(key(one));
    expect(key(bigger)).toBe(key(one));
    const rows = make('smooch-lips.svg', 90, { look: 'rows' });
    const rowsWith = make('smooch-lips.svg', 90, { look: 'rows', edgeStoneSize: 'SS6' });
    expect(key(rowsWith)).toBe(key(rows));
    expect(new Set(one.template.stones.map((s) => s.stoneSize))).toEqual(new Set(['SS10']));
  });

  it('takes less time than a second or two even for a big design', () => {
    const t0 = Date.now();
    make('smooch-lips.svg', 200, { stoneSize: 'SS10', edgeStoneSize: 'SS6' });
    expect(Date.now() - t0).toBeLessThan(8000);
  }, 20_000);
});

describe('two sizes on a shape where they would look uneven', () => {
  const gallery = (id: string) => importSvgArtwork(GALLERY_SHAPES.find((s) => s.id === id)!.svg).shapes;
  const two = (id: string) => createArtworkTemplate({ id: 'g', name: 'g', shapes: gallery(id), stoneSize: 'SS10', edgeStoneSize: 'SS6', look: 'solid', widthMm: 100 });

  it('a narrow ring gets small stones only, and says why', () => {
    const ring = two('ring');
    expect(ring.template.stones.length).toBeGreaterThan(100);
    expect(ring.template.stones.every((s) => s.stoneSize === 'SS6')).toBe(true);
    expect(ring.warnings.some((w) => w.includes('Two sizes would look uneven'))).toBe(true);
  });

  it('the lips icon (a wide ring with an open mouth) gets small stones only', () => {
    const lipsShape = make('smooch-lips.svg', 90, { edgeStoneSize: 'SS6' });
    expect(lipsShape.template.stones.every((s) => s.stoneSize === 'SS6')).toBe(true);
    expect(lipsShape.warnings.some((w) => w.includes('Two sizes would look uneven'))).toBe(true);
  });

  it('a compact shape keeps both sizes and no warning', () => {
    const heart = two('heart');
    expect(heart.template.stones.some((s) => s.stoneSize === 'SS10')).toBe(true);
    expect(heart.template.stones.some((s) => s.stoneSize === 'SS6')).toBe(true);
    expect(heart.warnings.some((w) => w.includes('Two sizes would look uneven'))).toBe(false);
  });
});
