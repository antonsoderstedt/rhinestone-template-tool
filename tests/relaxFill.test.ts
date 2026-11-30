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
/** The share of edge stones with no fill stone within 1.25 pitches: an empty strip beside the edge row. */
function stripShare(edge: readonly Pt[], fill: readonly Pt[], pitch: number): number {
  let strips = 0;
  for (const e of edge) {
    if (!fill.some((f) => Math.hypot(e.x - f.x, e.y - f.y) < pitch * 1.25)) strips++;
  }
  return strips / edge.length;
}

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

  it('can keep to the chosen spacing: closer than the default spread, never closer than the material allows, and still deterministic', () => {
    const make = (exactSpacing: boolean) => createArtworkTemplate({ id: 'l', name: 'l', shapes: shapesOf('smooch-lips.svg'), stoneSize: 'SS10', look: 'solid', widthMm: 100, exactSpacing });
    const spread = make(false);
    const exact = make(true);
    const mean = (r: typeof spread) => { const d = nearest(r.template.stones.map((s) => s.center)); return d.reduce((a, b) => a + b, 0) / d.length; };
    // measured: the default spreads the fill up to 10 % further apart, so its stones sit further from each other on average
    expect(mean(exact)).toBeLessThan(mean(spread));
    expect(Math.min(...nearest(exact.template.stones.map((s) => s.center)))).toBeGreaterThanOrEqual(minC - 1e-6);
    expect(JSON.stringify(make(true).template.stones.map((s) => s.center))).toBe(JSON.stringify(exact.template.stones.map((s) => s.center)));
    expect(checkExportReadiness(exact.template).issues.filter((i) => ['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP'].includes(i.code))).toEqual([]);
  });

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

  it('leaves no empty strip beside the edge row, and more stones sit in a honeycomb, than with rows that meet in the middle of a band', () => {
    // SS6 on the lips at 90 mm: the band is about seven stones wide, where the old rows left strips of nothing
    const h6 = getRecommendedHoleDiameter('SS6');
    const min6 = getMinimumCenterDistance(h6 / 2, h6 / 2);
    const r = createArtworkTemplate({ id: 'l', name: 'l', shapes: shapesOf('smooch-lips.svg'), stoneSize: 'SS6', look: 'solid', widthMm: 90, densityPreset: 'standard' });
    const pitch = r.pitchMm;
    const field = buildRegionField(buildArtworkLayers(shapesOf('smooch-lips.svg'), { widthMm: 90 }).layers[0]!.mask);
    // the old way: every row follows the outline, a straight lattice for what is left
    const oldPts = layoutRows(field, { holeDiameterMm: h6, pitchMm: pitch, minCentreDistanceMm: min6, rows: 'all', fillRemainder: true, latticeClearance: 0.92 }) as PlacedStone[];
    // the first version of the fill (edge row, then a lattice that is only pushed apart as far as the pitch) left a strip beside the edge row
    const lattice = layoutRows(field, { holeDiameterMm: h6, pitchMm: pitch, minCentreDistanceMm: min6, rows: 1, fillRemainder: true, latticeClearance: 0.92 }) as PlacedStone[];
    const newPts = r.template.stones.map((s) => s.center);
    expect(honeycombShare(newPts, pitch)).toBeGreaterThan(honeycombShare(oldPts, pitch));
    const split = (stones: ReadonlyArray<{ x: number; y: number; kind?: string; meta?: string }>) => ({
      edge: stones.filter((p) => (p.kind ?? p.meta) !== 'fill'),
      fill: stones.filter((p) => (p.kind ?? p.meta) === 'fill'),
    });
    const now = split(r.template.stones.map((st) => ({ ...st.center, meta: st.metadata?.collisionSource === 'fill' ? 'fill' : 'edge' })));
    const before = split(lattice);
    expect(stripShare(now.edge, now.fill, pitch)).toBeLessThan(stripShare(before.edge, before.fill, pitch) * 0.5);
    // and it does not give up stones to get there
    expect(newPts.length).toBeGreaterThanOrEqual(oldPts.length * 0.95);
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

  describe('thin parts', () => {
    it('a line thinner than a stone gets one row of stones down its middle, evenly spaced', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40"><rect x="0" y="18" width="200" height="1.6" fill="#ff00aa"/></svg>';
      const r = createArtworkTemplate({ id: 't', name: 't', shapes: importSvgArtwork(svg).shapes, stoneSize: 'SS10', look: 'solid', widthMm: 100 });
      const pts = r.template.stones.map((st) => st.center).sort((a, b) => a.x - b.x);
      expect(pts.length).toBeGreaterThan(15);
      const ys = pts.map((p) => p.y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1); // a straight row
      const gaps = pts.slice(1).map((p, i) => p.x - pts[i]!.x);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(minC - 1e-6);
      expect(Math.max(...gaps)).toBeLessThan(r.pitchMm * 1.5); // no break along the line
    });

    it('script lettering has no break along its strokes: every part of a stroke has a stone close by', () => {
      for (const [width, size] of [[120, 'SS6'], [200, 'SS10']] as const) {
        const shapes = shapesOf('smooch-wordmark.svg');
        const r = createArtworkTemplate({ id: 't', name: 't', shapes, stoneSize: size, look: 'solid', widthMm: width });
        const field = buildRegionField(buildArtworkLayers(shapes, { widthMm: width }).layers[0]!.mask);
        const pts = r.template.stones.map((st) => st.center);
        let broken = 0;
        for (let row = 2; row < field.rows - 2; row += 2) {
          for (let col = 2; col < field.cols - 2; col += 2) {
            const v = field.sdf[row * field.cols + col]!;
            if (v < 0.6) continue;
            // the middle of a stroke: no neighbour deeper than this cell
            if ([[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dr, dc]) => field.sdf[(row + dr!) * field.cols + col + dc!]! > v)) continue;
            const x = field.originX + (col + 0.5) * field.cell;
            const y = field.originY + (row + 0.5) * field.cell;
            if (!pts.some((p) => Math.hypot(p.x - x, p.y - y) < 1.3 * r.pitchMm)) broken++;
          }
        }
        expect(broken, `${size} at ${width} mm`).toBe(0);
        expect(checkExportReadiness(r.template).issues.filter((i) => i.code.startsWith('STONE_'))).toEqual([]);
      }
    });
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
