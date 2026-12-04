import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GALLERY_SHAPES } from '../app/lib/shapeGallery';
import { DEFAULT_EDITOR_STATE } from '../app/editor/EditorState';
import { ARTWORK_SETUPS, generateLookThumbnails, setupFromState, setupUpdates } from '../app/editor/artworkGeneration';

describe('the setups the Look control offers (ADR 0077)', () => {
  it('two sizes is the solid look with a smaller edge stone, nothing else', () => {
    expect(ARTWORK_SETUPS.map((s) => s.id)).toEqual(['outline', 'rows', 'solid', 'two-sizes']);
    expect(setupFromState('outline', null)).toBe('outline');
    expect(setupFromState('contour', null)).toBe('rows');
    expect(setupFromState('outline-fill', null)).toBe('solid');
    expect(setupFromState('outline-fill', 'SS6')).toBe('two-sizes');
    // another look keeps its own name even if an edge stone is still remembered
    expect(setupFromState('contour', 'SS6')).toBe('rows');
  });

  it('choosing a setup sets the look and the edge stone together', () => {
    expect(setupUpdates('two-sizes', 'SS10', null)).toEqual({ coverageMode: 'outline-fill', fillMode: 'outline-fill', edgeStoneSize: 'SS6' });
    expect(setupUpdates('two-sizes', 'SS10', 'SS8')).toMatchObject({ edgeStoneSize: 'SS8' });
    expect(setupUpdates('solid', 'SS10', 'SS6')).toEqual({ coverageMode: 'outline-fill', fillMode: 'outline-fill', edgeStoneSize: null });
    expect(setupUpdates('outline', 'SS10', 'SS6')).toEqual({ coverageMode: 'outline', fillMode: 'outline', edgeStoneSize: null });
    expect(setupUpdates('rows', 'SS10', null)).toMatchObject({ coverageMode: 'contour', edgeStoneSize: null });
    // nothing is smaller than SS6, so "two sizes" cannot be chosen there: no edge stone
    expect(setupUpdates('two-sizes', 'SS6', null).edgeStoneSize).toBeNull();
  });

  it('shows a picture of each setup, two sizes with both sizes of stone, and none for two sizes where there is no smaller stone', () => {
    // a compact shape: on a narrow or ring-like one two sizes falls back to small stones only (ADR 0076)
    const svg = GALLERY_SHAPES.find((s) => s.id === 'heart')!.svg;
    const tool = { ...DEFAULT_EDITOR_STATE.svgTool, uploadedSvgText: svg, targetWidthMm: 60 as number | '', targetHeightMm: '' as number | '', stoneSize: 'SS10' as const };
    const pictures = generateLookThumbnails(tool);
    expect(Object.keys(pictures).sort()).toEqual(['outline', 'rows', 'solid', 'two-sizes']);
    const radii = (id: 'solid' | 'two-sizes') => new Set(pictures[id]!.dots.map((d) => d.r));
    expect(radii('solid').size).toBe(1);
    expect(radii('two-sizes').size).toBe(2);
    // the pictures do not depend on what the tool is set to now
    expect(Object.keys(generateLookThumbnails({ ...tool, edgeStoneSize: 'SS6', coverageMode: 'outline-fill' })).length).toBe(4);
    expect(radii('solid').size).toBe(1);
    expect(Object.keys(generateLookThumbnails({ ...tool, stoneSize: 'SS6' })).sort()).toEqual(['outline', 'rows', 'solid']);
  }, 60_000);
});
