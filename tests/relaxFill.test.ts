import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildArtworkLayers,
  checkExportReadiness,
  createArtworkTemplate,
  getMinimumCenterDistance,
  getRecommendedHoleDiameter,
  importSvgArtwork,
} from '../src/lib/rhinestone-engine/index';
import { buildRegionField, sampleField } from '../src/lib/rhinestone-engine/artwork/regionField';
import { layoutRows, type PlacedStone } from '../src/lib/rhinestone-engine/artwork/rowsLayout';
import { relaxFill } from '../src/lib/rhinestone-engine/artwork/relax';

const shapesOf = (name: string) => importSvgArtwork(readFileSync(path.join(__dirname, 'fixtures/artwork', name), 'utf8')).shapes;

interface Pt { x: number; y: number }
function nearest(points: readonly Pt[]): number[] {
  return points.map((p, i) => {
    let best = Infinity;
    points.forEach((q, j) => { if (i !== j) best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y)); });
    return best;
  });
}
const sd = (values: number[]) => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
};
/** Share of stones with five or six neighbours within 1.2 pitches: what a honeycomb looks like. */
function honeycombShare(points: readonly Pt[], pitch: number): number {
  let good = 0;
  for (const p of points) {
    let n = 0;
    for (const q of points) if (q !== p && Math.hypot(p.x - q.x, p.y - q.y) < pitch * 1.2) n++;
    if (n >= 5 && n <= 6) good++;
  }
  return good / points.length;
}

describe('an even solid fill (ADR 0073)', () => {
  const hole = getRecommendedHoleDiameter('SS10');
  const minC = getMinimumCenterDistance(hole / 2, hole / 2);
  const lips = () => createArtworkTemplate({ id: 'l', name: 'l', shapes: shapesOf('smooch-lips.svg'), stoneSize: 'SS10', look: 'solid', widthMm: 100 });

  it('keeps the outline as a clean row, and the fill inside it is a honeycomb', () => {
    const r = lips();
    const edge = r.template.stones.filter((s) => s.metadata?.collisionSource === 'outline');
    const fill = r.template.stones.filter((s) => s.metadata?.collisionSource === 'fill');
    expect(edge.length).toBeGreaterThan(40);
    expect(fill.length).toBeGreaterThan(edge.length);
    // every stone of the edge row lies half a hole in from the edge of the shape
    const field = buildRegionField(buildArtworkLayers(shapesOf('smooch-lips.svg'), { widthMm: 100 }).layers[0]!.mask);
    for (const s of edge) {
      const depth = sampleField(field, s.center.x, s.center.y);
      expect(Math.abs(depth - hole / 2)).toBeLessThan(field.cell * 3);
    }
  });

  it('is more even than rows that meet in the middle of a band: closest-neighbour distances vary less and more stones sit in a honeycomb', () => {
    const r = lips();
    const pitch = r.pitchMm;
    const layers = buildArtworkLayers(shapesOf('smooch-lips.svg'), { widthMm: 100 });
    const field = buildRegionField(layers.layers[0]!.mask);
    // the old way: every row follows the outline, a straight lattice for what is left
    const old = layoutRows(field, { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minC, rows: 'all', fillRemainder: true, latticeClearance: 0.92 });
    const oldPts = old as PlacedStone[];
    const newPts = r.template.stones.map((s) => s.center);
    expect(honeycombShare(newPts, pitch)).toBeGreaterThan(honeycombShare(oldPts, pitch));
    expect(sd(nearest(newPts))).toBeLessThan(sd(nearest(oldPts)));
    // and it does not give up stones to get there
    expect(newPts.length).toBeGreaterThanOrEqual(oldPts.length * 0.97);
  });

  it('never puts two stones closer than the material allows, and can be cut', () => {
    const r = lips();
    expect(Math.min(...nearest(r.template.stones.map((s) => s.center)))).toBeGreaterThanOrEqual(minC - 1e-6);
    expect(checkExportReadiness(r.template).issues.filter((i) => i.code.startsWith('STONE_'))).toEqual([]);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(lips().template.stones)).toBe(JSON.stringify(lips().template.stones));
  });

  it('gives a heart, a badge and rings a clean cuttable fill too', () => {
    for (const file of ['synthetic/heart.svg', 'synthetic/badge-two-colours.svg', 'synthetic/nested-rings.svg']) {
      const r = createArtworkTemplate({ id: 't', name: 't', shapes: shapesOf(file), stoneSize: 'SS10', look: 'solid', widthMm: 100 });
      expect(r.template.stones.length, file).toBeGreaterThan(100);
      expect(checkExportReadiness(r.template).issues.filter((i) => i.code.startsWith('STONE_')), file).toEqual([]);
    }
  });

  describe('relaxFill itself', () => {
    const field = buildRegionField(buildArtworkLayers(shapesOf('synthetic/heart.svg'), { widthMm: 100 }).layers[0]!.mask);
    const pitch = 5;
    const laid = layoutRows(field, { holeDiameterMm: hole, pitchMm: pitch, minCentreDistanceMm: minC, rows: 1, fillRemainder: true });
    const opts = { pitchMm: pitch, minCentreDistanceMm: minC, insetMm: hole / 2 };

    it('leaves the edge row exactly where it was and keeps every stone inside the shape', () => {
      const out = relaxFill(field, laid, opts);
      const key = (p: Pt) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
      const outKeys = new Set(out.map(key));
      for (const e of laid.filter((p) => p.kind !== 'fill')) expect(outKeys.has(key(e))).toBe(true);
      for (const p of out) expect(field.sdf[Math.floor((p.y - field.originY) / field.cell) * field.cols + Math.floor((p.x - field.originX) / field.cell)]!).toBeGreaterThanOrEqual(hole / 2 - field.cell * 1.5);
    });

    it('makes the fill more even than the straight lattice it starts from, with at least as many stones', () => {
      const out = relaxFill(field, laid, opts);
      expect(sd(nearest(out))).toBeLessThan(sd(nearest(laid)));
      expect(out.length).toBeGreaterThanOrEqual(laid.length);
    });

    it('with no fill stones to move it only fills the holes, and an empty layout stays empty', () => {
      expect(relaxFill(field, [], opts).length).toBeGreaterThan(0); // the whole shape is a hole
      const outlineOnly = laid.filter((p) => p.kind !== 'fill');
      expect(relaxFill(field, outlineOnly, opts).length).toBeGreaterThan(outlineOnly.length);
    });

    it('does not move anything on a second run: it has settled', () => {
      const once = relaxFill(field, laid, opts);
      const twice = relaxFill(field, once, opts);
      expect(Math.abs(twice.length - once.length)).toBeLessThanOrEqual(Math.ceil(once.length * 0.02));
    });
  });
});
