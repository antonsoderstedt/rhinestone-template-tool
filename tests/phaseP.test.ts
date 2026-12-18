import { describe, expect, it } from 'vitest';
import { GALLERY_SHAPES } from '@/app/lib/shapeGallery';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';
import { createBasicSvgExport } from '@/src/lib/rhinestone-engine/export/svgExport';
import { heartRows } from '@/src/lib/rhinestone-engine/artwork/heartRows';
import { DEFAULT_EDITOR_STATE } from '@/app/editor/EditorState';
import { generateArtwork } from '@/app/editor/auto/defaultArtwork';
import { compute } from '@/app/editor/auto/compute';
import { buildProjectFileFromEditorState } from '@/app/editor/projectPersistence';
import { parseRhinestoneProject, autoSingles } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { getMinimumEdgeSpacingMm } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { sizeLayers } from '@/app/editor/sizeComparison';

const profile = 'magic-flock-cricut-maker';
const source = GALLERY_SHAPES.find(s => s.id === 'heart')!.svg;
describe('P • chevrons and crown arcs', () => {
  it.each(autoSingles)('keeps mirrored %s rows with the same outer edge in all three versions', async size => {
    for (const design of ['balanced', 'elegant', 'coverage'] as const) {
      const sets: Set<string>[] = [];
      for (const mode of ['heart1', 'heart3', 'heartV'] as const) {
        const input = { width: 100, profile, design, size, mode };
        const layout = heartRows(input)!;
        expect(heartRows(input)).toEqual(layout);
        const { points } = layout;
        const s = spec(size, profile);
        expect(minimumHoleGap(points.map(center => ({ center, holeDiameterMm: s.holeDiameterMm })))).toBeGreaterThanOrEqual(getMinimumEdgeSpacingMm(profile));
        const xs = points.map(p => p.x);
        expect(Math.max(...xs) - Math.min(...xs) + s.holeDiameterMm).toBeCloseTo(100, 2);
        const key = (x: number, y: number) => Math.round(x * 1000) + '/' + y;
        const set = new Set(points.map(p => key(p.x, p.y)));
        expect(set.size).toBe(points.length);
        expect(points.every(p => set.has(key(120 - p.x, p.y)))).toBe(true);
        if (sets.length) expect([...sets.at(-1)!].every(p => set.has(p))).toBe(true);
        sets.push(set);
      }
      expect(sets[1]!.size).toBeGreaterThan(sets[0]!.size);
      expect(sets[2]!.size).toBeGreaterThan(sets[1]!.size);
    }
  });
  it('rejects physically impossible stock and oversize inputs', () => {
    const input = { width: 10, profile, size: 'SS10' as const, mode: 'heart3' as const };
    for (const width of [0, 10, NaN, 1001]) expect(heartRows({ ...input, width })).toBeUndefined();
  });
});

describe('P • adaptive area placement', () => {
  it('keeps the original SS6 benchmark and removes gaps around both false endpoints', async () => {
    const { planSizes } = await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
    const artwork = await sizeLayers({ type: 'svg', svg: source, widthMm: 100 }, true);
    for (const design of ['coverage', 'elegant'] as const) {
      const job = { artwork, profile, design, small: 'SS6', large: 'SS10', guided: true, compose: true,
        balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;
      const before = planSizes(job).alternatives.small!.template;
      expect(before.stones).toHaveLength(design === 'coverage' ? 701 : 458);
      const after = planSizes({ ...job, adaptive: true }).alternatives.small!.template;
      const worst = (points: typeof before.stones) => {
        let max = 0;
        for (const cx of [36.7, 83.5]) {
          const close = points.filter(({ center: p }) => Math.hypot(p.x - cx, p.y - 38.7) < 14);
          for (let x = cx - 6; x <= cx + 6; x += .25) for (let y = 33; y <= 45; y += .25) {
            max = Math.max(max, Math.min(...close.map(({ center: p }) => Math.hypot(p.x - x, p.y - y))));
          }
        }
        return max;
      };
      expect(worst(after.stones)).toBeLessThan(worst(before.stones) * .85);
      expect(minimumHoleGap(after.stones)).toBeGreaterThanOrEqual(getMinimumEdgeSpacingMm(profile));
      const final = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => after });
      expect(final.validation?.valid).toBe(true);
      const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      expect(final.template?.stones.slice().sort(byId)).toEqual(after.stones.slice().sort(byId));
      expect(createBasicSvgExport(after).match(/<circle\b/g)).toHaveLength(after.stones.length);
    }
  }, 30000);
});

describe('P in the Artwork editor', () => {
  const settings = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source,
    autoPolicy: 'SS10', targetWidthMm: 101.6, artworkPlacement: 'balanced' } as const;

  it.each(['heartV', 'heart3', 'heart1'] as const)('preserves %s across comparison, save and export', async autoRows => {
    const svgTool = { ...settings, autoRows };
    const { template } = await generateArtwork(svgTool);
    const result = await compute({ source, name: 'Heart', width: 101.6, profile, autoRows, settings,
      pair: ['SS6', 'SS10'], mode: 'large' });
    expect(template.stones).toEqual(result.choices.large!.stones);
    expect(template.stones.every(s => s.stoneSize === 'SS10' && s.holeDiameterMm === 3.43)).toBe(true);
    const saved = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
    expect(parseRhinestoneProject(JSON.stringify(saved)).generatorState).toMatchObject({ autoRows, autoPolicy: 'SS10' });
    expect(createBasicSvgExport(template).match(/<circle\b/g)).toHaveLength(template.stones.length);
  });
  it('refuses unrelated sources, undersized triples and mandatory mixed stock', async () => {
    for (const patch of [{ uploadedSvgText: GALLERY_SHAPES.find(s => s.id === 'star')!.svg },
      { targetWidthMm: 25.4 }, { autoPolicy: 'both' }] as const) {
      await expect(generateArtwork({ ...settings, autoRows: 'heart3', ...patch })).rejects.toThrow('HEART_UNAVAILABLE');
    }
  });
});
