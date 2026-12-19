import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE } from '@/app/editor/EditorState';
import { normalizeSvgToolUpdate } from '@/app/editor/editorState/normalize';
import { generateArtwork } from '@/app/editor/auto/defaultArtwork';
import { buildProjectFileFromEditorState } from '@/app/editor/projectPersistence';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';
import { compute } from '@/app/editor/auto/compute';
import { autoPairs, autoSingles, parseRhinestoneProject } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { createBasicSvgExport } from '@/src/lib/rhinestone-engine/export/svgExport';
import { artworkShapes } from '@/app/lib/artworkShapes';

const source = '<svg xmlns="http://www.w3.org/2000/svg"><rect x="1" y="2" width="70" height="48" fill="#204060"/></svg>';
const current = normalizeSvgToolUpdate(DEFAULT_EDITOR_STATE.svgTool, { uploadedSvgText: source });
describe('Auto size policy', () => {
  it.each(autoSingles)('uses only %s on uploaded artwork', async autoPolicy => {
    const { template } = await generateArtwork({ ...current, targetWidthMm: 65, autoPolicy });
    expect([...new Set(template.stones.map(s => s.stoneSize))]).toEqual([autoPolicy]);
    expect(template.metadata?.stoneSize).toBe(autoPolicy);
    expect(template.metadata?.edgeStoneSize).toBeUndefined();
  }, 20000);
  it('keeps the selection on import and across a saved project', () => {
    const svgTool = normalizeSvgToolUpdate({ ...current, autoPolicy: 'SS12', autoPair: 'SS8+SS20' }, { uploadedSvgText: source });
    const save = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
    const raw = JSON.stringify(save);
    expect(parseRhinestoneProject(raw).generatorState).toMatchObject({ autoPolicy: 'SS12', autoPair: 'SS8+SS20' });
    expect(() => parseRhinestoneProject(raw.replace('"SS12"', '"SS19"'))).toThrow();
  });
  it('never substitutes one size for a mandatory mix', async () => {
    const { template } = await generateArtwork({ ...current, autoPolicy: 'both', targetWidthMm: 100 });
    expect(new Set(template.stones.map(s => s.stoneSize))).toEqual(new Set(['SS6', 'SS10']));
    await expect(generateArtwork({ ...current, autoPolicy: 'both', targetWidthMm: 3 })).rejects.toThrow();
  }, 20000);
});
describe('Artwork motifs', () => {
  it('includes all original designs and the twelve signs with unique sources', () => {
    expect(artworkShapes.filter(s => s.group === 'Zodiac')).toHaveLength(12);
    expect(new Set(artworkShapes.map(s => s.svg)).size).toBe(artworkShapes.length);
    expect(new Set(artworkShapes.map(s => s.id)).size).toBe(artworkShapes.length);
    expect(autoPairs).toHaveLength(15);
  });
  it.each(artworkShapes)('$label retains validated hole positions after spacing and export', async shape => {
    for (const mode of ['SS10', 'both'] as const) {
      const { template } = await generateArtwork({ ...current, uploadedSvgText: shape.svg, targetWidthMm: 110, autoPolicy: mode });
      const final = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => template });
      expect(final.validation?.valid).toBe(true);
      expect(final.template?.stones).toEqual(template.stones);
      expect(template.stones.length).toBeGreaterThan(20);
      expect(new Set(template.stones.map(s => s.stoneSize))).toEqual(new Set(mode === 'both' ? ['SS6', 'SS10'] : ['SS10']));
      expect(createBasicSvgExport(template).match(/<circle\b/g)).toHaveLength(template.stones.length);
    }
  });
  it('matches comparison and rejects a motif that is too small', async () => {
    const svg = artworkShapes[0]!.svg;
    const artwork = normalizeSvgToolUpdate(current, { uploadedSvgText: svg, autoPolicy: 'SS6' });
    expect(artwork.autoRows).toBe('curves');
    const { template } = await generateArtwork({ ...artwork, targetWidthMm: 104 });
    const comparison = await compute({ name: 'same', source: svg, pair: ['SS6', 'SS10'], width: 104, mode: 'auto', profile: 'magic-flock-cricut-maker' });
    expect(template.stones).toEqual(comparison.choices.small!.stones);
    await expect(generateArtwork({ ...artwork, targetWidthMm: 5, autoPolicy: 'both' })).rejects.toThrow();
  });
});
