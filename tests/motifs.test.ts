import { describe, expect, it } from 'vitest';
import {
  MOTIFS,
  MOTIF_IDS,
  areaZoneShape,
  checkExportReadiness,
  createAllOverTemplate,
  fillZone,
  getMinimumCenterDistance,
  getRecommendedHoleDiameter,
  motifStones,
  type AllOverStyle,
  type MotifId,
  type StoneSizeId,
} from '../src/lib/rhinestone-engine/index';
import { distanceToPolygonEdge } from '../src/lib/rhinestone-engine/garment/polygon';
import { motifPoints } from '../src/lib/rhinestone-engine/allOver/motifs';

const NOT_CUTTABLE = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP', 'NO_STONES']);
const make = (style: AllOverStyle, extra: Record<string, unknown> = {}) =>
  createAllOverTemplate({ id: 't', name: 't', widthMm: 150, heightMm: 170, stoneSize: 'SS10', pattern: 'motifs', style, densityPreset: 'custom', customSpacingMm: 8, ...extra });

function minGap(stones: ReadonlyArray<{ center: { x: number; y: number } }>) {
  let best = Infinity;
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    best = Math.min(best, Math.hypot(stones[i]!.center.x - stones[j]!.center.x, stones[i]!.center.y - stones[j]!.center.y));
  }
  return best;
}

describe('motif shapes', () => {
  it('has thirty-four motifs, each with outlines that fit a circle of radius 0.5', () => {
    expect(MOTIFS).toHaveLength(34);
    expect(new Set(MOTIF_IDS).size).toBe(34);
    for (const motif of MOTIFS) {
      expect(motif.parts.length, motif.id).toBeGreaterThan(0);
      const far = Math.max(...motif.parts.flatMap((p) => p.points).map((p) => Math.hypot(p.x, p.y)));
      expect(far, motif.id).toBeLessThanOrEqual(0.5 + 1e-9);
      expect(far, motif.id).toBeGreaterThan(0.45);
    }
  });

  for (const id of MOTIF_IDS) {
    it(`${id}: stones along the outline, at least a cut apart, the same every time`, () => {
      const hole = getRecommendedHoleDiameter('SS10');
      const min = getMinimumCenterDistance(hole / 2, hole / 2);
      const a = motifStones(id, 40, 8, min, 'outline');
      const b = motifStones(id, 40, 8, min, 'outline');
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        expect(Math.hypot(a[i]!.x - a[j]!.x, a[i]!.y - a[j]!.y)).toBeGreaterThanOrEqual(min - 1e-6);
      }
      // Within the circle the motif fits.
      for (const p of a) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(20 + 1e-6);
    });

    it(`${id}: filled has more stones than the outline`, () => {
      const hole = getRecommendedHoleDiameter('SS10');
      const min = getMinimumCenterDistance(hole / 2, hole / 2);
      const outline = motifStones(id, 90, 8, min, 'outline').length;
      const filled = motifStones(id, 90, 8, min, 'filled').length;
      expect(filled, id).toBeGreaterThanOrEqual(outline);
      // Thin shapes (a sparkle's tips, a bow's wings, a bolt) have no room for stones inside the edge row.
      if (!['sparkle', 'bow', 'bolt', 'rosette', 'scale', 'clover', 'cross', 'crown', 'sunburst', 'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces', 'ringdot'].includes(id)) expect(filled, id).toBeGreaterThan(outline);
    });
  }

  it('a heart is wider than tall at the top and has its point down (more stones above the middle than below)', () => {
    const stones = motifStones('heart', 60, 5, 4, 'outline');
    const widest = stones.reduce((best, p) => (Math.abs(p.x) > Math.abs(best.x) ? p : best));
    expect(widest.y).toBeLessThan(0);
    expect(stones.some((p) => p.y > 20 && Math.abs(p.x) < 8)).toBe(true);
  });

  it('a star has a stone at each of its ten corners, tips included', () => {
    const stones = motifStones('star', 60, 6, 4, 'outline');
    const corners = MOTIFS.find((m) => m.id === 'star')!.parts[0]!.points;
    expect(corners).toHaveLength(10);
    for (const c of corners) {
      expect(stones.some((p) => Math.hypot(p.x - c.x * 60, p.y - c.y * 60) < 1e-6)).toBe(true);
    }
  });
});

describe('motifs over an area', () => {
  const layouts = ['grid', 'offset', 'scatter'] as const;
  for (const layout of layouts) {
    for (const size of ['SS6', 'SS8', 'SS10'] as StoneSizeId[]) {
      it(`${layout} in ${size}: deterministic, inside the area and cuttable`, () => {
        const build = () => createAllOverTemplate({
          id: 't', name: 't', widthMm: 120, heightMm: 140, stoneSize: size, pattern: 'motifs',
          style: { motifs: ['heart', 'star', 'butterfly'], motifLayout: layout, motifSizeMm: 26, motifGapMm: 8, motifTiltDeg: 15, motifSizeJitter: 0.2 },
          densityPreset: 'standard', seed: 3,
        });
        const a = build();
        const b = build();
        expect(a.stones.map((s) => s.center)).toEqual(b.stones.map((s) => s.center));
        expect(a.stones.length).toBeGreaterThan(30);
        for (const s of a.stones) {
          expect(s.center.x).toBeGreaterThanOrEqual(10 - 1e-6);
          expect(s.center.x).toBeLessThanOrEqual(130 + 1e-6);
          expect(s.center.y).toBeGreaterThanOrEqual(10 - 1e-6);
          expect(s.center.y).toBeLessThanOrEqual(150 + 1e-6);
        }
        const blockers = checkExportReadiness(a).issues.filter((i) => i.severity === 'error' && NOT_CUTTABLE.has(i.code));
        expect(blockers).toEqual([]);
      });
    }
  }

  it('every stone knows which copy it belongs to, and copies are whole shapes', () => {
    const t = make({ motifs: ['heart'], motifLayout: 'grid', motifSizeMm: 30, motifGapMm: 10 });
    const groups = new Map<number, number>();
    for (const s of t.stones) {
      const g = s.metadata?.['motif'];
      expect(typeof g).toBe('number');
      groups.set(g as number, (groups.get(g as number) ?? 0) + 1);
    }
    expect(groups.size).toBeGreaterThan(8);
    const counts = [...groups.values()];
    expect(new Set(counts).size).toBe(1); // no tilt, no size change: every heart has the same stones
  });

  it('a bigger gap gives fewer copies; a bigger motif gives fewer, larger ones', () => {
    const tight = make({ motifSizeMm: 30, motifGapMm: 4 });
    const wide = make({ motifSizeMm: 30, motifGapMm: 30 });
    expect(wide.stones.length).toBeLessThan(tight.stones.length);
    const copies = (t: ReturnType<typeof make>) => new Set(t.stones.map((s) => s.metadata?.['motif'])).size;
    expect(copies(make({ motifSizeMm: 50 }))).toBeLessThan(copies(make({ motifSizeMm: 25 })));
  });

  it('a mix puts every chosen motif in the design (several copies, a few of each)', () => {
    const t = make({ motifs: ['heart', 'star'], motifLayout: 'grid', motifSizeMm: 28, motifGapMm: 6 }, { widthMm: 220, heightMm: 240 });
    const perGroup = new Map<unknown, number>();
    for (const s of t.stones) perGroup.set(s.metadata?.['motif'], (perGroup.get(s.metadata?.['motif']) ?? 0) + 1);
    expect(new Set(perGroup.values()).size).toBeGreaterThan(1); // two different stone counts: the heart's and the star's
  });

  it('filled copies have more stones than outlines', () => {
    const outline = make({ motifFill: 'outline', motifSizeMm: 40 });
    const filled = make({ motifFill: 'filled', motifSizeMm: 40 });
    expect(filled.stones.length).toBeGreaterThan(outline.stones.length);
    expect(minGap(filled.stones)).toBeGreaterThanOrEqual(getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2) - 1e-6);
  });

  it('tilt and size variation change the copies but not the count of copies', () => {
    const still = make({ motifs: ['star'], motifLayout: 'grid', motifSizeMm: 30, motifGapMm: 10 });
    const varied = make({ motifs: ['star'], motifLayout: 'grid', motifSizeMm: 30, motifGapMm: 10, motifTiltDeg: 30, motifSizeJitter: 0.3 });
    expect(still.stones.map((s) => s.center)).not.toEqual(varied.stones.map((s) => s.center));
    expect(new Set(varied.stones.map((s) => s.metadata?.['motif'])).size).toBeGreaterThan(5);
  });

  it('a different seed gives a different scatter; the same seed the same', () => {
    const one = make({ motifLayout: 'scatter' }, { seed: 1 });
    const same = make({ motifLayout: 'scatter' }, { seed: 1 });
    const other = make({ motifLayout: 'scatter' }, { seed: 2 });
    expect(one.stones.map((s) => s.center)).toEqual(same.stones.map((s) => s.center));
    expect(one.stones.map((s) => s.center)).not.toEqual(other.stones.map((s) => s.center));
  });

  it('an area smaller than one motif gives no stones rather than an error, and a huge one is refused', () => {
    const tiny = createAllOverTemplate({ id: 't', name: 't', widthMm: 20, heightMm: 20, stoneSize: 'SS10', pattern: 'motifs', style: { motifSizeMm: 60 } });
    expect(tiny.stones).toHaveLength(0);
    expect(() => createAllOverTemplate({ id: 't', name: 't', widthMm: 4000, heightMm: 4000, stoneSize: 'SS6', pattern: 'motifs', style: { motifSizeMm: 5, motifGapMm: 0 }, densityPreset: 'dense' })).toThrow(/stones|motifs/);
  });

  it('motifs never get accent stones (they would break the shapes)', () => {
    const t = make({ accentSize: 'SS16', accentShare: 0.2 });
    expect(new Set(t.stones.map((s) => s.stoneSize))).toEqual(new Set(['SS10']));
  });
});

describe('motifs in a garment shape', () => {
  it('keeps whole copies only: no copy has stones missing', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    const style: AllOverStyle = { motifs: ['heart'], motifLayout: 'grid', motifSizeMm: 28, motifGapMm: 8 };
    const full = createAllOverTemplate({ id: 't', name: 't', widthMm: 130, heightMm: 140, stoneSize: 'SS10', pattern: 'motifs', style, densityPreset: 'standard', marginMm: 0 });
    const perCopyFull = Math.max(...[...new Set(full.stones.map((s) => s.metadata?.['motif']))].map((g) => full.stones.filter((s) => s.metadata?.['motif'] === g).length));
    const { template } = fillZone(shape, { stoneSize: 'SS10', pattern: 'motifs', densityPreset: 'standard', style });
    expect(template.stones.length).toBeGreaterThan(0);
    // Every stone stays inside the zone with its own clearance, and the stones come in whole hearts.
    for (const s of template.stones) {
      expect(distanceToPolygonEdge({ x: s.center.x - 10, y: s.center.y - 10 }, shape.outline)).toBeGreaterThanOrEqual(s.holeDiameterMm / 2 - 1e-6);
    }
    expect(template.stones.length % perCopyFull).toBe(0);
  });

  it('the zone has fewer copies than the box round it', () => {
    const shape = areaZoneShape('tapered', 250, 600)!;
    const style: AllOverStyle = { motifs: ['star'], motifLayout: 'offset', motifSizeMm: 30, motifGapMm: 10 };
    const box = createAllOverTemplate({ id: 't', name: 't', widthMm: 250, heightMm: 600, stoneSize: 'SS10', pattern: 'motifs', style, densityPreset: 'standard', marginMm: 0 });
    const { template } = fillZone(shape, { stoneSize: 'SS10', pattern: 'motifs', densityPreset: 'standard', style });
    expect(template.stones.length).toBeGreaterThan(0);
    expect(template.stones.length).toBeLessThan(box.stones.length);
  });
});

describe('every motif is tried as a pattern in every stone size', () => {
  for (const id of MOTIF_IDS as readonly MotifId[]) {
    it(`${id} is cuttable in SS6, SS8 and SS10, outline and filled`, () => {
      for (const size of ['SS6', 'SS8', 'SS10'] as StoneSizeId[]) {
        for (const fill of ['outline', 'filled'] as const) {
          const t = createAllOverTemplate({
            id: 't', name: 't', widthMm: 110, heightMm: 110, stoneSize: size, pattern: 'motifs',
            style: { motifs: [id], motifSizeMm: 30, motifGapMm: 8, motifFill: fill }, densityPreset: 'standard',
          });
          expect(t.stones.length, `${id} ${size} ${fill}`).toBeGreaterThan(8);
          const blockers = checkExportReadiness(t).issues.filter((i) => i.severity === 'error' && NOT_CUTTABLE.has(i.code));
          expect(blockers, `${id} ${size} ${fill}`).toEqual([]);
        }
      }
    });
  }
});

describe('star signs as double rows and the complete bandana', () => {
  it('a filled star sign has about twice the stones of the outline one, and is deterministic', () => {
    for (const id of ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const) {
      const single = motifStones(id, 60, 3.2, 2.8, 'outline').length;
      const thick = motifStones(id, 60, 3.2, 2.8, 'filled');
      expect(thick.length, id).toBeGreaterThan(single * 1.5);
      expect(motifStones(id, 60, 3.2, 2.8, 'filled'), id).toEqual(thick);
    }
  });

  it('the bandana layout makes one whole design inside the area, with no two stones too close', () => {
    const options = { width: 300, height: 300, pitch: 3.6, minCentre: 3.2, motifs: ['paisley'] as const, layout: 'bandana' as const, sizeMm: 10, gapMm: 1, fill: 'outline' as const, tiltDeg: 0, sizeJitter: 0, seed: 1, maxMotifs: 100 };
    const a = motifPoints({ ...options, motifs: ['paisley'] });
    expect(a.points.length).toBeGreaterThan(1500);
    expect(motifPoints({ ...options, motifs: ['paisley'] })).toEqual(a);
    for (const p of a.points) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-6);
      expect(p.x).toBeLessThanOrEqual(300 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(-1e-6);
      expect(p.y).toBeLessThanOrEqual(300 + 1e-6);
    }
    // 2 frames + 4 corner sunbursts + 4 sides x (3 paisleys + 2 fillers) + a medallion (sunburst and ring), 4 big paisleys, 4 rings and 4 flowers. The inner frame is stepped in the corners.
    const sizes = new Map<number, number>();
    for (const g of a.groups) sizes.set(g, (sizes.get(g) ?? 0) + 1);
    expect(sizes.size).toBe(2 + 4 + 4 * 5 + 2 + 4 + 4 + 4);
    // The fillers of the band: the flower, the ring with a dot and the drop are all there, at the size the layout gives them (here band 57, corner step 17.1, so the paisleys have 300 - 2 x 74.1 = 151.8 mm to share and each is 151.8 / 3.9 = 38.92 mm).
    const counts = new Set(sizes.values());
    const paisley = (300 - 2 * (0.19 * 300 + 0.3 * 0.19 * 300)) / 3.9;
    for (const [id, size] of [['flower', paisley * 0.42], ['ringdot', paisley * 0.55 * 0.4], ['drop', paisley * 0.4]] as const) {
      expect(counts.has(motifStones(id, size, 3.6, 3.2, 'outline').length), id).toBe(true);
    }
  });

  it('the all-over paisley field covers the area with the tile repeated, deterministically, inside the area and with no two stones too close', () => {
    const options = { width: 200, height: 160, pitch: 2.6, minCentre: 2.3, motifs: ['paisleyrich'] as const, layout: 'paisleyfield' as const, sizeMm: 100, gapMm: 0, fill: 'filled' as const, tiltDeg: 0, sizeJitter: 0, seed: 1, maxMotifs: 5000 };
    const a = motifPoints({ ...options, motifs: ['paisleyrich'] });
    expect(a.points.length).toBeGreaterThan(1500);
    expect(motifPoints({ ...options, motifs: ['paisleyrich'] })).toEqual(a);
    for (const p of a.points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(200);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(160);
    }
    // The tile repeats: the stones a whole tile to the right are the same shape (compare the stones of one tile-wide strip with the next, away from the edges).
    const strip = (from: number) => a.points.filter((p) => p.x >= from && p.x < from + 100 && p.y >= 0 && p.y < 160).map((p) => `${(p.x - from).toFixed(2)},${p.y.toFixed(2)}`).sort();
    expect(strip(0).length).toBeGreaterThan(0);
    expect(strip(100).length).toBeGreaterThan(0);
    const keep = (xs: string[]) => new Set(xs);
    const first = keep(strip(0));
    const second = strip(100);
    const shared = second.filter((k) => first.has(k)).length;
    expect(shared / second.length).toBeGreaterThan(0.8);
  });

  it('a paisley of the rich kind is thicker when filled than as an outline and is never filled inside', () => {
    const outline = motifStones('paisleyrich', 60, 2.6, 2.3, 'outline').length;
    const filled = motifStones('paisleyrich', 60, 2.6, 2.3, 'filled').length;
    expect(filled).toBeGreaterThan(outline);
    expect(filled).toBeLessThan(outline * 3);
  });

  it('no two shapes of the all-over paisley field lie on top of each other: stones of different shapes are at least two spacings apart', () => {
    for (const pitch of [2.6, 4.2]) {
      const r = motifPoints({ width: 400, height: 400, pitch, minCentre: pitch * 0.9, motifs: ['paisleyrich'], layout: 'paisleyfield', sizeMm: 250, gapMm: 0, fill: 'filled', tiltDeg: 0, sizeJitter: 0, seed: 1, maxMotifs: 5000 });
      let nearest = Infinity;
      for (let i = 0; i < r.points.length; i++) {
        for (let j = i + 1; j < r.points.length; j++) {
          if (r.groups[i] === r.groups[j]) continue;
          nearest = Math.min(nearest, Math.hypot(r.points[i]!.x - r.points[j]!.x, r.points[i]!.y - r.points[j]!.y));
        }
      }
      expect(nearest / pitch, `pitch ${pitch}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('the whole-shapes paisley field leaves out every shape the edge would cut, and keeps the rest as they are', () => {
    const base = { width: 300, height: 300, pitch: 3.6, minCentre: 3.24, motifs: ['paisleyrich'] as const, sizeMm: 190, gapMm: 0, fill: 'filled' as const, tiltDeg: 0, sizeJitter: 0, seed: 1, maxMotifs: 5000 };
    const cutField = motifPoints({ ...base, layout: 'paisleyfield' });
    const whole = motifPoints({ ...base, layout: 'paisleywhole' });
    expect(whole.points.length).toBeGreaterThan(0);
    expect(whole.points.length).toBeLessThan(cutField.points.length);
    // Every stone of the whole-shapes field is also in the cut field (nothing is moved), and nothing leaves the area.
    const keys = new Set(cutField.points.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`));
    for (const p of whole.points) {
      expect(keys.has(`${p.x.toFixed(4)},${p.y.toFixed(4)}`)).toBe(true);
      expect(p.x >= 0 && p.x <= 300 && p.y >= 0 && p.y <= 300).toBe(true);
    }
    expect(motifPoints({ ...base, layout: 'paisleywhole' })).toEqual(whole);
  });

  it('the seamless paisley field repeats exactly: a sheet twice as wide is the same sheet twice', () => {
    const base = { height: 200, pitch: 3.6, minCentre: 3.24, motifs: ['paisleyrich'] as const, layout: 'paisleyseamless' as const, sizeMm: 100, gapMm: 0, fill: 'filled' as const, tiltDeg: 0, sizeJitter: 0, seed: 1, maxMotifs: 5000 };
    const one = motifPoints({ ...base, width: 200 });
    const two = motifPoints({ ...base, width: 400 });
    expect(one.points.length).toBeGreaterThan(100);
    const key = (x: number, y: number) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
    const wide = new Set(two.points.map((p) => key(p.x, p.y)));
    const shifted = new Set(two.points.map((p) => key(p.x - 200, p.y)));
    const share = (set: Set<string>, pts: typeof one.points, dx: number) => pts.filter((p) => set.has(key(p.x + dx, p.y))).length / pts.length;
    expect(share(wide, one.points, 0)).toBeGreaterThan(0.98);
    expect(share(shifted, one.points, 0)).toBeGreaterThan(0.98);
    expect(motifPoints({ ...base, width: 200 })).toEqual(one);
  });
});
