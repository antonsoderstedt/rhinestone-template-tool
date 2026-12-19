import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer } from '@/app/editor/EditorState';
import { generateSvgArtworkAsync } from '@/app/editor/artworkWorkerClient';
import { normalizeSvgToolUpdate } from '@/app/editor/editorState/normalize';
import { compute } from '@/app/editor/auto/compute';
import { buildProjectFileFromEditorState } from '@/app/editor/projectPersistence';
import { parseRhinestoneProject } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';
import { generateSvgArtwork } from '@/app/editor/artworkCore';

const source = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="#173649" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" d="M80 79C102 56 119 100 90 112C53 130 21 81 49 47C88 1 159 32 156 95C152 167 57 197 8 130"/></svg>';
const original = DEFAULT_EDITOR_STATE.svgTool;
const uploaded = normalizeSvgToolUpdate(original, { uploadedSvgText: source });
describe('Artwork in the editor', () => {
  it('adapts a new upload and preserves the setting on reload and in comparison', async () => {
    const settings = { ...uploaded, targetWidthMm: 120, autoPolicy: 'SS6' as const, layerStoneColours: { '#173649': '#112233' } };
    expect(settings.autoRows).toBe('protected');
    const savedLines = normalizeSvgToolUpdate(settings, { uploadedSvgText: source,
      renderMode: 'vector-layout', artworkPlacement: 'balanced', autoRows: 'curves' });
    expect(savedLines.autoRows).toBe('curves');
    expect((await generateSvgArtworkAsync(savedLines)).template.metadata?.generatedBy).toBe('motifPlan');
    const { template } = await generateSvgArtworkAsync(settings);
    const result = await compute({ source, name: 'upload', width: 120, profile: 'magic-flock-cricut-maker',
      pair: ['SS6', 'SS10'], mode: 'small', autoRows: 'protected', settings });
    expect(template.stones).toEqual(result.choices.small!.stones);
    expect(template.stones.every(s => s.metadata?.stoneColour === '#112233' && s.stoneSize === 'SS6')).toBe(true);
    const saved = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool: settings });
    const text = JSON.stringify(saved);
    expect(parseRhinestoneProject(text).generatorState).toMatchObject({ autoRows: 'protected' });
    expect(() => parseRhinestoneProject(text.replace('"protected"', '"invalid"'))).toThrow();
    expect(normalizeSvgToolUpdate(settings, { uploadedSvgText: source, renderMode: 'vector-layout',
      artworkPlacement: 'balanced' }).autoRows).toBe('area');
  }, 20000);

  it('uses the verified Auto O winner for area placement, unchanged after final spacing', async () => {
    expect(uploaded.artworkPlacement).toBe('balanced');
    const generated = await generateSvgArtworkAsync({ ...uploaded, autoRows: 'area', targetWidthMm: 170 });
    const final = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => generated.template });
    const comparison = await compute({ source, name: 'spiral', width: 170, profile: 'magic-flock-cricut-maker', pair: ['SS6', 'SS10'], mode: 'auto' });
    expect(final.validation?.valid).toBe(true);
    expect(final.template?.stones).toHaveLength(693);
    expect(final.template?.stones).toEqual(comparison.choices.auto!.stones);
    expect(generated.info.source.length).toBeGreaterThan(0);
  }, 30000);
  it('keeps the existing generator when a file predates the new setting or Classic is chosen', async () => {
    const restored = normalizeSvgToolUpdate(uploaded, { uploadedSvgText: source, renderMode: 'vector-layout', coverageMode: 'outline' });
    for (const settings of [restored, { ...uploaded, artworkPlacement: 'classic' as const }]) {
      expect(await generateSvgArtworkAsync(settings)).toEqual(generateSvgArtwork(settings));
    }
  });
  it('round trips the selected style and pair and rejects unknown engines', () => {
    const state = editorReducer({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg' }, { type: 'UPDATE_SVG_TOOL', updates: { ...uploaded, artworkPlacement: 'elegant', autoPair: 'SS6+SS16' } });
    const saved = buildProjectFileFromEditorState(state)!;
    expect(parseRhinestoneProject(JSON.stringify(saved)).generatorState).toMatchObject({ artworkPlacement: 'elegant', autoPair: 'SS6+SS16' });
    expect(() => parseRhinestoneProject(JSON.stringify(saved).replace('"elegant"', '"unexpected"'))).toThrow();
  });
  it('runs raster uploads through Auto, respects colours, and does not switch back silently', async () => {
    const settings = normalizeSvgToolUpdate(original, { assetKind: 'image', uploadedImageDataUrl: 'data:image/png;base64,abc' });
    expect(settings.artworkPlacement).toBe('balanced');
    const rgba = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 8; i < 24; i++)for (let j = 8; j < 24; j++) rgba.set([0, 0, 0, 255], 4 * (32 * i + j));
    const image = { rgba, widthPx: 32, heightPx: 32 };
    const result = await generateSvgArtworkAsync({ ...settings, layerStoneColours: { '#000000': '#336699' } }, image);
    expect(result.template.metadata?.generatedBy).toBe('protected');
    const filled = await generateSvgArtworkAsync({ ...settings, autoRows: 'area' }, image);
    expect(filled.template.metadata?.generatedBy).toBe('planSizes');
    expect(result.template.stones.length).toBeGreaterThan(0);
    expect(result.template.stones.every(s => s.metadata?.stoneColour === '#336699')).toBe(true);
    await expect(generateSvgArtworkAsync({ ...settings, layerRoles: { '#000000': 'ignore' } }, image)).rejects.toThrow();
  });
});
