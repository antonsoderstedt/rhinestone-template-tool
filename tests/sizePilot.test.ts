import { sizeLayers, compareSizes } from '@/app/editor/sizeComparison';
import { jobs, rasterJob } from './quality/sizeJobs';
import { it, expect, describe } from 'vitest';
import { readFileSync } from 'node:fs';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { buildArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { planSizes, recolourLocked, type SizeJob } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { planSplitForMat } from '@/src/lib/rhinestone-engine/index';
import type { Stone } from '@/src/lib/rhinestone-engine/types/index';

function setup(name: string, widthMm: number): SizeJob {
  const file = name.startsWith('T') ? 'placement/' : 'artwork/';
  const svg = readFileSync('tests/fixtures/' + file + name + '.svg', 'utf8');
  return { artwork: buildArtworkLayers(importSvgArtwork(svg).shapes, { widthMm, robustScan: true }), small: 'SS6', large: 'SS10' };
}
const xy = (s: Stone) => [s.id, s.center.x, s.center.y, s.stoneSize, s.holeDiameterMm, s.metadata?.layerColour];
describe('stage D', () => {
  it('passes real outline text, including accents, through the final adapter', async () => {
    const artwork = await sizeLayers(jobs.find(j => j.id === 'T13-font')!.source());
    const result = await compareSizes({ artwork, small: 'SS6', large: 'SS10' });
    expect(result.parts).toHaveLength(8);
    expect(result.required?.selections).toHaveLength(8);
    expect(result.required!.template.stones.every(s => Number.isFinite(s.center.x))).toBe(true);
  }, 20000);
  it.each([1200, 1201, 2400])('keeps the island and opening after raster sampling at %ipx', async n => {
    const artwork = await sizeLayers(rasterJob(n));
    expect(artwork.warnings.join(' ')).toContain('isolated');
    const result = await compareSizes({ artwork, small: 'SS6', large: 'SS10' });
    expect(result.parts).toHaveLength(2);
    expect(result.parts.flatMap(p => p.holes)).toHaveLength(1);
    expect(result.auto!.selections).toHaveLength(2);
  }, 20000);
  it('rejects invalid images and reversed sizes', async () => {
    await expect(sizeLayers({ type: 'raster', image: { widthPx: 2, heightPx: 2, rgba: [] }, widthMm: 32 })).rejects.toThrow(/RGBA/);
    expect(() => planSizes({ ...setup('T01', 107.6), large: 'SS6' })).toThrow(/increasing/);
  });

  it.each([['smooch-wordmark', 350], ['smooch-lips', 90.8]] as const)('compares singles and real mixed placements on %s', (name, width) => {
    const plan = planSizes(setup(name, width));
    expect(plan.auto).toBeDefined();
    const req = plan.required!;
    if (name === 'smooch-wordmark') {
      expect(plan.runs[0]).toHaveLength(6);
      expect(new Set(req.selections.map(s => s.method)).size).toBe(1);
      expect(plan.alternatives.local).toBeDefined();
    } else {
      expect(plan.runs).toEqual([]);
      expect(plan.auto!.counts.small).toBe(0);
    }
    const stones = req.template.stones;
    expect(stones.filter(s => s.stoneSize === 'SS10').length).toBeGreaterThan(10);
    expect(stones.filter(s => s.stoneSize === 'SS6').length).toBeGreaterThan(10);
    expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508 - 1e-8);
    expect(plan.parts.some(p => p.options.some(o => o.method === 'core'))).toBe(true);
    expect(plan.parts.every(p => p.options.every(o => o.rounds <= 6))).toBe(true);
  }, 30000);
  it('keeps the approved single row on a ring and offers no invented mix on a tiny motif', () => {
    const p = planSizes(setup('T01', 107.6));
    expect(p.auto!.template.stones).toHaveLength(66);
    expect(p.required).toBeUndefined();
    const tiny = planSizes({ ...setup('T01', 107.6), artwork: buildArtworkLayers(importSvgArtwork('<svg><circle r="1.5"/></svg>').shapes, { widthMm: 3 }) });
    expect(tiny.required).toBeUndefined();
    expect(tiny.auto!.template.stones).toHaveLength(1);
    expect(tiny.reason).toBeTruthy();
  });
  it('solves a shared edge independently of enumeration order, restores and recolours without moving', () => {
    const input = setup('T14', 160);
    const a = planSizes(input).required!.template;
    const b = planSizes({ ...input, artwork: { ...input.artwork, layers: [...input.artwork.layers].reverse() } }).required!.template;
    expect(a.stones.map(xy)).toEqual(b.stones.map(xy));
    const left = a.stones.filter(s => s.metadata?.layerColour === '#156f79');
    expect(left.length).toBeGreaterThan(20);
    const replay = planSizes({ ...input, locks: left }).required!.template;
    expect(replay.stones.filter(s => s.metadata?.layerColour === '#156f79').map(xy)).toEqual(left.map(xy));
    const restored = recolourLocked(JSON.parse(JSON.stringify(a)), { '#156f79': '#aa1122' });
    expect(restored.stones.map(xy)).toEqual(a.stones.map(xy));
    expect(restored.stones.find(s => s.id === left[0]!.id)!.metadata?.stoneColour).toBe('#aa1122');
    const split = planSplitForMat(restored, { shortSideMm: 105, longSideMm: 105 });
    expect(split.parts.length).toBeGreaterThan(1);
    expect(split.parts.flatMap(p => p.stones).map(xy).sort()).toEqual(a.stones.map(xy).sort());
  }, 30000);
  it('stops conflicting locks and changed size restrictions before selecting a candidate', () => {
    const input = setup('T14', 110), stone = planSizes(input).auto!.template.stones[0]!;
    expect(() => planSizes({ ...input, locks: [stone, { ...stone, id: 'other' }] })).toThrow(/lock/i);
    expect(() => planSizes({ ...input, locks: [{ ...stone, stoneSize: 'SS20' }] })).toThrow(/lock/i);
  });
});

it('finishes only requested single-colour donors without changing their geometry', () => {
  const job: SizeJob = { ...setup('synthetic/heart', 75), guided: true, compose: true,
    design: 'balanced', scene: true, structure: true, balanceRows: true, character: true };
  const full = planSizes(job);
  for (const donorStock of ['small', 'large', 'both'] as const) {
    const focused = planSizes({ ...job, donorStock });
    const read = (p: typeof full) => donorStock === 'both' ? p.required : p.alternatives[donorStock];
    expect(read(full)?.template.stones.length).toBeGreaterThan(0);
    expect(read(focused)?.template.stones).toEqual(read(full)?.template.stones);
    expect(focused.alternatives.core).toBeUndefined();
    expect(focused.alternatives.detail).toBeUndefined();
    expect(focused.auto).toBeUndefined();
  }
}, 30000);
