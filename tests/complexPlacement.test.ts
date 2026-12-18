import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { buildArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { analyseParts, chooseRows } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { planComplex } from '@/src/lib/rhinestone-engine/artwork/complexLayout';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';

function job(id: string, widthMm: number) {
  const file = id === 'T07' ? 'artwork/smooch-wordmark' : 'placement/' + id;
  const svg = readFileSync('tests/fixtures/' + file + '.svg', 'utf8');
  const built = buildArtworkLayers(importSvgArtwork(svg).shapes, { widthMm, robustScan: true });
  const field = buildRegionField(built.layers[0]!.mask);
  return { field, shapes: built.placedShapes!, pitch: 4.188, minimum: 3.938, hole: 3.43 };
}
describe('part planning', () => {
  it('resists brief changes of width and keeps a true taper', () => {
    expect(new Set(chooseRows([1, 2, 1, 2, 1, 2, 1]))).toEqual(new Set([1]));
    expect(chooseRows([3, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1])).toEqual([3, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1]);
  });
  it('keeps three arms and one common node', () => {
    const input = job('T06', 88);
    const part = analyseParts(input)[0]!;
    expect(part.ends).toHaveLength(3);
    expect(part.junctions).toHaveLength(1);
    const result = planComplex(input);
    expect(result.stones.filter(s => Math.hypot(s.x - 54, s.y - 54) < 2)).toHaveLength(1);
    for (const [x, y] of [[12, 12], [96, 12], [54, 105]]) expect(result.stones.some(s => Math.hypot(s.x - x!, s.y - y!) < 0.01)).toBe(true);
  });
  it('protects the eyes, smile and two accents', () => {
    expect(analyseParts(job('T11', 102))[0]!.holes).toHaveLength(3);
    const loops = planComplex(job('T12', 106));
    expect(loops.parts.filter(p => p.role === 'accent')).toHaveLength(2);
    expect(loops.stones.filter(s => s.kind === 'edge' && s.y < 18)).toHaveLength(2);
  });
  it('copies an unobstructed pair of wings', () => {
    expect(planComplex(job('T09', 150)).parts.some(p => p.copyOf)).toBe(true);
  });
  it('does not mirror the cut wing', () => {
    expect(planComplex(job('T09-cut', 150)).parts.some(p => p.copyOf)).toBe(false);
  });
  it('preserves both letter openings in the wordmark', () => {
    const text = analyseParts(job('T07', 350));
    expect(text.flatMap(p => p.holes).length).toBeGreaterThanOrEqual(2);
  });
  it.each([['T05', 120], ['T06', 88], ['T09', 150], ['T10', 112], ['T11', 102], ['T12', 106], ['T13', 185]] as const)('checks %s', (id, width) => {
    const result = planComplex(job(id, width));
    expect(result.stones.length).toBeGreaterThan(10);
    expect(minimumHoleGap(result.stones.map(center => ({ center, holeDiameterMm: 3.43 })))).toBeGreaterThanOrEqual(.508 - 1e-8);
  });
});

import { comparePlacement, placementCases } from './quality/placement';
import complexCases from './quality/complex.json';

describe('stage C after final editor spacing', () => {
  for (const fixture of [...placementCases.slice(4), ...complexCases]) {
    it('compares ' + fixture.id, async () => {
      const { solid, pilot } = await comparePlacement(fixture, 'complex');
      expect(solid.baselineMatch).toBe(true);
      expect(pilot.adjustment?.adjustedStoneCount).toBe(0);
      expect(pilot.minGapMm).toBeGreaterThanOrEqual(.508 - 1e-8);
      expect(pilot.issues).toEqual(solid.issues);
      if ('edge' in fixture && fixture.edge) {
        expect(pilot.points).toEqual(solid.points);
        expect(pilot.sizes?.complete).toBe(false);
        return;
      }
      expect(pilot.method).toBe('complex');
      const parts = pilot.parts!;
      expect(parts.reduce((n, p) => n + p.count, 0)).toEqual(pilot.count);
      const pts = pilot.points.map(([x, y, d]) => ({ x: Number(x), y: Number(y), r: Number(d) / 2 }));
      for (const part of parts) {
        const local = pts.filter((_, i) => pilot.partIds![i] === part.id);
        for (const hole of part.holes) for (const p of local)
          expect(Math.hypot(p.x - hole.x, p.y - hole.y)).toBeGreaterThanOrEqual(hole.radius + p.r - 1e-7);
      }
      if (fixture.id === 'T05') {
        const lanes = parts[0]!.lanes;
        expect(lanes.length).toBeGreaterThan(1);
        expect(lanes[0]!.breaks).toEqual([]);
        const row = lanes[0]!.placed;
        for (let i = 1; i < row.length; i++)expect(Math.hypot(row[i]!.x - row[i - 1]!.x, row[i]!.y - row[i - 1]!.y)).toBeLessThan(1.25 * 4.188);
        expect(Math.min(...row.map(p => p.x))).toBeLessThan(11);
        expect(Math.max(...row.map(p => p.x))).toBeGreaterThan(129);
      }
      if (fixture.id.startsWith('T07')) {
        const counters = parts.filter(p => p.holes.length);
        expect(counters).toHaveLength(2);
        expect(counters.every(p => !p.copyOf)).toBe(true);
      }
      if (fixture.id === 'T09') {
        const a = pts.filter((_, i) => pilot.partIds![i] === parts[0]!.id);
        const b = pts.filter((_, i) => pilot.partIds![i] === parts[1]!.id);
        expect(a.length).toBe(b.length);
        for (const p of a) expect(b.filter(q => Math.hypot(q.x + p.x - 170, q.y - p.y) < .02)).toHaveLength(1);
      }
      if (fixture.id === 'T10') {
        expect(parts[0]!.method).toEqual('closed');
        expect(parts.slice(1).every(p => p.count > 25)).toBe(true);
        expect(pts.some(p => Math.hypot(p.x - 66, p.y - 66) < 7)).toBe(false);
      }
      if (fixture.id === 'T11') {
        expect(parts).toHaveLength(1);
        expect(parts[0]!.holes).toHaveLength(3);
        // From each drop tip there must be a chain of neighbouring stones to the face.
        for (const [x, y] of [[39, 144], [87, 134]] as const) {
          const chain = pts.filter(p => Math.hypot(p.x - x, p.y - y) < 4.2);
          const visited = new Set(chain);
          for (const p of chain) {
            if (p.y < 108) break;
            for (const q of pts) if (!visited.has(q) && Math.hypot(q.x - p.x, q.y - p.y) < 5.55) {
              chain.push(q); visited.add(q);
            }
          }
          expect(chain.some(p => p.y < 108)).toBe(true);
        }
      }
      if (fixture.id === 'T12') {
        expect(parts.filter(p => p.role === 'accent' && p.count === 1)).toHaveLength(2);
        expect(parts.find(p => p.role === 'stroke')!.lanes).toHaveLength(1);
        expect(pilot.warnings.length).toBeGreaterThan(0);
      }
      if (fixture.id === 'T13-extra') {
        expect(parts.filter(p => p.role === 'accent' && p.count === 1)).toHaveLength(4);
        expect(parts.some(p => p.role === 'stroke' && p.copyOf)).toBe(true);
      }
    }, 30000);
  }
});
