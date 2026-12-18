import { describe, it, expect } from 'vitest';
import {
  LEGACY_OUTLINE_FONT_ID,
  parseRhinestoneProject,
  serializeRhinestoneProject,
  type RhinestoneProjectFile,
} from '../src/lib/rhinestone-engine/index';

describe('Project format — parseRhinestoneProject', () => {
  it('parses a valid outline-text project', () => {
    const project: RhinestoneProjectFile = {
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Test Outline Text SS10',
      exportSettings: undefined,
      editableState: undefined,
      activeTool: undefined,
      manualToolState: undefined,
      generatorState: {
        generatorId: 'outline-text',
        text: 'SMOOCH',
        stoneSize: 'SS10',
        outlineTextStyle: 'outline',
        fontId: LEGACY_OUTLINE_FONT_ID,
        fontSizeMm: 25,
        targetWidthMm: 100,
        targetHeightMm: null,
        preserveAspectRatio: true,
        align: 'left',
        letterSpacingMm: 2,
        lineSpacingMm: 8,
        coverageMode: 'outline',
        fillMode: 'outline',
        fillPattern: 'offset-grid',
        placementPattern: 'default',
        contourSettings: undefined,
        radialSettings: undefined,
        densityPreset: 'standard',
        customSpacingMm: 4.0,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
      },
    };
    const json = serializeRhinestoneProject(project);
    const parsed = parseRhinestoneProject(json);
    expect(parsed).toEqual(project);
  });

  it('migrates legacy outline-text projects without fontId to the original vector font', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Legacy Outline Text',
      generatorState: {
        generatorId: 'outline-text',
        text: 'SMOOCH',
        stoneSize: 'SS10',
        fontSizeMm: 25,
        targetWidthMm: null,
        targetHeightMm: null,
        preserveAspectRatio: true,
        align: 'left',
        letterSpacingMm: 2,
        lineSpacingMm: 8,
        fillMode: 'outline',
        fillPattern: 'offset-grid',
        densityPreset: 'standard',
        customSpacingMm: 4,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
      },
    });

    const parsed = parseRhinestoneProject(json);
    expect(parsed.generatorState.generatorId).toBe('outline-text');
    if (parsed.generatorState.generatorId === 'outline-text') {
      expect(parsed.generatorState.fontId).toBe(LEGACY_OUTLINE_FONT_ID);
      expect(parsed.generatorState.outlineTextStyle).toBe('outline');
    }
  });

  it('infers filled typography for legacy outline-text projects with fill placement', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Legacy Filled Outline Text',
      generatorState: {
        generatorId: 'outline-text',
        text: 'SMOOCH',
        stoneSize: 'SS10',
        fontId: 'archivo-black',
        fontSizeMm: 25,
        targetWidthMm: null,
        targetHeightMm: null,
        preserveAspectRatio: true,
        align: 'left',
        letterSpacingMm: 2,
        lineSpacingMm: 8,
        coverageMode: 'fill',
        fillMode: 'fill',
        fillPattern: 'offset-grid',
        densityPreset: 'standard',
        customSpacingMm: 4,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
      },
    });

    const parsed = parseRhinestoneProject(json);
    expect(parsed.generatorState.generatorId).toBe('outline-text');
    if (parsed.generatorState.generatorId === 'outline-text') {
      expect(parsed.generatorState.outlineTextStyle).toBe('filled-typography');
    }
  });

  it('parses a manual-editor project with stones', () => {
    const project: RhinestoneProjectFile = {
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Manual Editor 3 stones',
      generatorState: {
        generatorId: 'manual-editor',
        stones: [
          { id: 'manual-0', x: 10, y: 10, stoneSize: 'SS10', holeDiameterMm: 3.0 },
          { id: 'manual-1', x: 20, y: 10, stoneSize: 'SS10', holeDiameterMm: 3.0 },
          { id: 'manual-2', x: 15, y: 20, stoneSize: 'SS10', holeDiameterMm: 3.0 },
        ],
        includeGuideBox: true,
        paddingMm: 5,
      },
    };
    const json = serializeRhinestoneProject(project);
    const parsed = parseRhinestoneProject(json);
    expect(parsed).toEqual(project);
  });

  it('parses dot-matrix-text with all layout v2 fields', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Dot Matrix Test',
      generatorState: {
        generatorId: 'dot-matrix-text',
        text: 'HELLO',
        stoneSize: 'SS6',
        includeGuideBox: false,
        includeLabels: true,
        paddingMm: 3,
        densityPreset: 'dense',
        customSpacingMm: 3.5,
        targetWidthMm: 50,
        targetHeightMm: 30,
        preserveAspectRatio: false,
        align: 'center',
        letterSpacingColumns: 2,
        lineSpacingRows: 3,
      },
    });
    const parsed = parseRhinestoneProject(json);
    expect(parsed.generatorState.generatorId).toBe('dot-matrix-text');
    if (parsed.generatorState.generatorId === 'dot-matrix-text') {
      expect(parsed.generatorState.text).toBe('HELLO');
      expect(parsed.generatorState.align).toBe('center');
    }
  });

  it('rejects invalid JSON', () => {
    expect(() => parseRhinestoneProject('not json')).toThrow('Invalid file');
  });

  it('rejects incompatible schema version', () => {
    const json = JSON.stringify({
      schemaVersion: 999,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Bad Version',
      generatorState: { generatorId: 'manual-grid', stoneSize: 'SS10', columns: 5, rows: 3, includeGuideBox: true, includeLabels: false, paddingMm: 5, densityPreset: 'standard', customSpacingMm: 4 },
    });
    expect(() => parseRhinestoneProject(json)).toThrow('Incompatible project file');
  });

  it('rejects missing generatorId', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'No Generator',
      generatorState: { text: 'HELLO' },
    });
    expect(() => parseRhinestoneProject(json)).toThrow('generatorId must be one of');
  });

  it('rejects invalid stone size', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Bad Stone Size',
      generatorState: {
        generatorId: 'manual-grid',
        stoneSize: 'SS99',
        columns: 5,
        rows: 3,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
        densityPreset: 'standard',
        customSpacingMm: 4,
      },
    });
    expect(() => parseRhinestoneProject(json)).toThrow('stoneSize must be one of');
  });

  it('ignores unknown top-level fields (forward-compatible)', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Future Field Test',
      futureField: 'will be ignored',
      generatorState: {
        generatorId: 'manual-grid',
        stoneSize: 'SS10',
        columns: 5,
        rows: 3,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
        densityPreset: 'standard',
        customSpacingMm: 4,
      },
    });
    expect(() => parseRhinestoneProject(json)).not.toThrow();
  });
});

describe('Project format — serializeRhinestoneProject', () => {
  it('produces valid JSON', () => {
    const project: RhinestoneProjectFile = {
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Serialize Test',
      generatorState: {
        generatorId: 'manual-grid',
        stoneSize: 'SS10',
        columns: 5,
        rows: 3,
        includeGuideBox: true,
        includeLabels: false,
        paddingMm: 5,
        densityPreset: 'standard',
        customSpacingMm: 4,
      },
    };
    const json = serializeRhinestoneProject(project);
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('round-trips without loss', () => {
    const project: RhinestoneProjectFile = {
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Round Trip Test',
      exportSettings: undefined,
      editableState: undefined,
      activeTool: undefined,
      manualToolState: undefined,
      generatorState: {
        generatorId: 'svg-upload',
        uploadedSvgText: '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="5"/></svg>',
        stoneSize: 'SS12',
        includeGuideBox: false,
        includeLabels: true,
        paddingMm: 8,
        targetWidthMm: 120,
        targetHeightMm: 80,
        preserveAspectRatio: false,
        coverageMode: 'outline',
        densityPreset: 'loose',
        customSpacingMm: 5.5,
        cleanupEnabled: true,
        cleanupSimplify: true,
        cleanupSimplifyTol: 0.5,
        cleanupRemoveTiny: false,
        cleanupMinLength: 2,
        cleanupRemoveDups: true,
        cleanupDupTol: 0.1,
        fillMode: 'fill',
        fillPattern: 'grid',
        placementPattern: 'default',
        contourSettings: undefined,
        radialSettings: undefined,
      },
    };
    const json = serializeRhinestoneProject(project);
    const parsed = parseRhinestoneProject(json);
    expect(parsed).toEqual(project);
  });

  it('keeps the two-size and exact-spacing settings of artwork, and refuses an edge stone that is not a stone size', () => {
    const state = (extra: Record<string, unknown>) => JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'Two sizes',
      generatorState: {
        generatorId: 'svg-upload', uploadedSvgText: '<svg xmlns="http://www.w3.org/2000/svg"/>', stoneSize: 'SS10', includeGuideBox: false, includeLabels: false, paddingMm: 5,
        targetWidthMm: 100, targetHeightMm: 50, preserveAspectRatio: true, coverageMode: 'fill', densityPreset: 'standard', customSpacingMm: 4,
        cleanupEnabled: true, cleanupSimplify: true, cleanupSimplifyTol: 0.5, cleanupRemoveTiny: false, cleanupMinLength: 2, cleanupRemoveDups: true, cleanupDupTol: 0.1,
        fillMode: 'fill', fillPattern: 'grid', placementPattern: 'default', ...extra,
      },
    });
    const parsed = parseRhinestoneProject(state({ edgeStoneSize: 'SS6', exactSpacing: true }));
    expect(parsed.generatorState).toMatchObject({ edgeStoneSize: 'SS6', exactSpacing: true });
    // saved as null (one size): stays null; an older file without the setting has none
    expect(parseRhinestoneProject(state({ edgeStoneSize: null })).generatorState).toMatchObject({ edgeStoneSize: null });
    expect((parseRhinestoneProject(state({})).generatorState as { edgeStoneSize?: unknown }).edgeStoneSize).toBeUndefined();
    expect(() => parseRhinestoneProject(state({ edgeStoneSize: 'SS99' }))).toThrow(/edgeStoneSize/);
    expect(() => parseRhinestoneProject(state({ exactSpacing: 'yes' }))).toThrow(/exactSpacing/);
    // the fill pattern of the inside: a known pattern is kept, an older file has none, an unknown one is refused
    expect(parseRhinestoneProject(state({ interiorPattern: 'hex' })).generatorState).toMatchObject({ interiorPattern: 'hex' });
    expect((parseRhinestoneProject(state({})).generatorState as { interiorPattern?: unknown }).interiorPattern).toBeUndefined();
    expect(() => parseRhinestoneProject(state({ interiorPattern: 'zigzag' }))).toThrow(/interiorPattern/);
  });
});

describe('Project format — text source of a shape (untrusted input)', () => {
  const base = (source: unknown) =>
    JSON.stringify({
      schemaVersion: 1,
      savedAt: '2026-07-30T12:00:00.000Z',
      projectName: 'P',
      generatorState: { generatorId: 'manual-editor', stones: [], stoneSize: 'SS10', includeGuideBox: true, includeLabels: false, paddingMm: 5 },
      parts: [{
        id: 'part-1', name: 'Hi', offsetX: 0, offsetY: 0,
        outline: [[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]],
        fill: { stoneSize: 'SS10' },
        source,
        stones: [],
      }],
    });
  const origin = { x: 1, y: 2 };

  it('keeps well-formed text settings and drops values of the wrong kind', () => {
    const parsed = parseRhinestoneProject(base({ tool: 'text', origin, settings: { text: 'HI', stoneSize: 'SS10', fontSizeMm: 30, align: 7, curveAmount: 'x', evil: { a: 1 } } }));
    expect(parsed.parts![0]!.source).toEqual({ tool: 'text', origin, settings: { text: 'HI', stoneSize: 'SS10', fontSizeMm: 30 } });
  });

  it('keeps edge size, contour and radial settings and drops invalid enum values', () => {
    const contourSettings = { rowCount: 2, rowSpacingMm: 3, direction: 'inward' };
    const radialSettings = { ringSpacingMm: 4, centerOffsetXmm: 0, centerOffsetYmm: 0, includeCenterStone: true };
    const parsed = parseRhinestoneProject(base({
      tool: 'text', origin,
      settings: { text: 'HI', stoneSize: 'SS10', edgeStoneSize: 'SS6', contourSettings, radialSettings, mode: 'bogus', align: 'bogus', coverageMode: 'bogus', placementPattern: 'radial' },
    }));
    expect(parsed.parts![0]!.source!.settings).toEqual({ text: 'HI', stoneSize: 'SS10', edgeStoneSize: 'SS6', contourSettings, radialSettings, placementPattern: 'radial' });
    const nullEdge = parseRhinestoneProject(base({ tool: 'text', origin, settings: { text: 'HI', stoneSize: 'SS10', edgeStoneSize: null, contourSettings: { rowCount: 'x' } } }));
    expect(nullEdge.parts![0]!.source!.settings).toEqual({ text: 'HI', stoneSize: 'SS10', edgeStoneSize: null });
  });

  it('leaves out contour and radial settings outside the safe ranges', () => {
    const radial = (ringSpacingMm: number) => ({ ringSpacingMm, centerOffsetXmm: 0, centerOffsetYmm: 0, includeCenterStone: true });
    const settings = (extra: Record<string, unknown>) => parseRhinestoneProject(base({ tool: 'text', origin, settings: { text: 'HI', stoneSize: 'SS10', ...extra } })).parts![0]!.source!.settings;
    expect(settings({ radialSettings: radial(0) })).not.toHaveProperty('radialSettings');
    expect(settings({ radialSettings: radial(0.0001) })).not.toHaveProperty('radialSettings');
    expect(settings({ contourSettings: { rowCount: 1e9, rowSpacingMm: 3, direction: 'inward' } })).not.toHaveProperty('contourSettings');
    expect(settings({ contourSettings: { rowCount: 2.5, rowSpacingMm: 3, direction: 'inward' } })).not.toHaveProperty('contourSettings');
    expect(settings({ radialSettings: radial(4) })).toHaveProperty('radialSettings');
  });

  it('keeps the Artwork tool settings of a shape (the SVG and its sizing) and drops the rest', () => {
    const parsed = parseRhinestoneProject(base({ tool: 'svg', origin, settings: { uploadedSvgText: '<svg/>', svgFileName: 'a.svg', stoneSize: 'SS10', targetWidthMm: 40, targetHeightMm: '', renderMode: 'bogus', dimensionUnit: 'in', evil: { a: 1 }, assetKind: 'image' } }));
    expect(parsed.parts![0]!.source).toEqual({ tool: 'svg', origin, settings: { uploadedSvgText: '<svg/>', svgFileName: 'a.svg', stoneSize: 'SS10', targetWidthMm: 40, targetHeightMm: '', dimensionUnit: 'in', assetKind: 'svg' } });
    expect(parseRhinestoneProject(base({ tool: 'svg', origin, settings: { stoneSize: 'SS10' } })).parts![0]!.source).toBeUndefined();
    expect(parseRhinestoneProject(base({ tool: 'svg', origin, settings: { uploadedSvgText: 7, stoneSize: 'SS10' } })).parts![0]!.source).toBeUndefined();
  });

  it('keeps the picture of an Artwork shape when it is a small image and refuses anything else', () => {
    const picture = 'data:image/png;base64,iVBORw0KGgo=';
    const parsed = parseRhinestoneProject(base({ tool: 'svg', origin, settings: { uploadedImageDataUrl: picture, imageFileName: 'a.png', imageColorCount: 2, imageThreshold: 128, imageInvert: false, stoneSize: 'SS10' } }));
    expect(parsed.parts![0]!.source!.settings).toEqual({ uploadedImageDataUrl: picture, imageFileName: 'a.png', imageColorCount: 2, imageThreshold: 128, imageInvert: false, stoneSize: 'SS10', assetKind: 'image' });
    expect(parseRhinestoneProject(base({ tool: 'svg', origin, settings: { uploadedImageDataUrl: 'javascript:alert(1)', stoneSize: 'SS10' } })).parts![0]!.source).toBeUndefined();
  });

  it('drops a source whose text is not a string or whose stone size is unknown', () => {
    expect(parseRhinestoneProject(base({ tool: 'text', origin, settings: { text: 42, stoneSize: 'SS10' } })).parts![0]!.source).toBeUndefined();
    expect(parseRhinestoneProject(base({ tool: 'text', origin, settings: { text: 'HI', stoneSize: 'SS99' } })).parts![0]!.source).toBeUndefined();
    expect(parseRhinestoneProject(base({ tool: 'text', origin: { x: 'a', y: 1 }, settings: { text: 'HI', stoneSize: 'SS10' } })).parts![0]!.source).toBeUndefined();
  });
});

describe('Project format — safe ranges for generator settings', () => {
  const project = (extra: Record<string, unknown>) =>
    JSON.stringify({
      schemaVersion: 1, savedAt: '2026-07-30T12:00:00.000Z', projectName: 'P',
      generatorState: {
        generatorId: 'outline-text', text: 'HI', stoneSize: 'SS10', fontId: LEGACY_OUTLINE_FONT_ID, fontSizeMm: 25, targetWidthMm: null, targetHeightMm: null,
        preserveAspectRatio: true, align: 'left', letterSpacingMm: 2, lineSpacingMm: 8, fillMode: 'outline', fillPattern: 'offset-grid',
        densityPreset: 'standard', customSpacingMm: 4, includeGuideBox: true, includeLabels: false, paddingMm: 5, ...extra,
      },
    });
  it('refuses a radial ring spacing of 0 and a huge contour row count at the top level too', () => {
    expect(() => parseRhinestoneProject(project({ radialSettings: { ringSpacingMm: 0, centerOffsetXmm: 0, centerOffsetYmm: 0, includeCenterStone: true } }))).toThrow(/ring spacing/);
    expect(() => parseRhinestoneProject(project({ contourSettings: { rowCount: 1e9, rowSpacingMm: 3, direction: 'inward' } }))).toThrow(/rows/);
  });
  it('accepts the values the tool offers', () => {
    expect(() => parseRhinestoneProject(project({ radialSettings: { ringSpacingMm: 20, centerOffsetXmm: 0, centerOffsetYmm: 0, includeCenterStone: false }, contourSettings: { rowCount: 12, rowSpacingMm: 20, direction: 'inward' } }))).not.toThrow();
  });
});

describe('Project format — groups inside groups', () => {
  const file = (innerGroups: unknown) =>
    JSON.stringify({
      schemaVersion: 1, savedAt: '2026-07-30T12:00:00.000Z', projectName: 'P',
      generatorState: { generatorId: 'manual-editor', stones: [], stoneSize: 'SS10', includeGuideBox: true, includeLabels: false, paddingMm: 5 },
      parts: [{ id: 'a', name: 'A', offsetX: 0, offsetY: 0, groupId: 'g2', groupName: 'Outer', innerGroups, stones: [] }],
    });

  it('keeps the inner groups of a part and drops malformed entries', () => {
    const parsed = parseRhinestoneProject(file([{ id: 'g1', name: 'Inner' }, { id: 5 }, 'x', { id: '' }]));
    expect(parsed.parts![0]!.innerGroups).toEqual([{ id: 'g1', name: 'Inner' }]);
    expect(parseRhinestoneProject(file('nope')).parts![0]!.innerGroups).toBeUndefined();
  });
});
