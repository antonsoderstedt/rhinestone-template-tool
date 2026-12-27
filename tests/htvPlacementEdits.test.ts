import { describe, expect, it } from 'vitest';
import { createHtvVectorLayer, DEFAULT_HTV_STATE, htvReducer } from '../app/htv/HtvState';
import { combineVectorLayers, worldPolylinesForVectorLayer } from '../app/htv/htvFormOps';

function panel(id: string, x: number) {
  return createHtvVectorLayer({
    id, x, y: 25, placementId: 'full-back', sourceKind: 'svg-upload',
    naturalWidthMm: 10, naturalHeightMm: 10,
    polylines: [{ closed: true, points: [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 0, y: 5 }] }],
  });
}

describe('HTV placement edits', () => {
  const first = { ...panel('a', 40), scale: 2, flipX: true };
  const last = { ...panel('b', 60), rotationDeg: 90 };
  const layers = [first, panel('untouched', 50), last, panel('top', 100)];
  const combined = combineVectorLayers([first, last]);
  const layer = createHtvVectorLayer({
    id: 'merged', sourceKind: 'library-asset', placementId: first.placementId,
    x: combined.centerX, y: combined.centerY, polylines: combined.polylines,
    naturalWidthMm: combined.widthMm, naturalHeightMm: combined.heightMm,
  });
  const merge = { type: 'COMBINE_LAYERS' as const, ids: ['a', 'b'], layer };

  it('preserves world coordinates and the top selected slot with one undo', () => {
    const source = [first, last].flatMap(worldPolylinesForVectorLayer);
    expect(worldPolylinesForVectorLayer(layer)).toEqual(source);
    const state = { ...structuredClone(DEFAULT_HTV_STATE), layers };
    const merged = htvReducer(state, merge);
    expect(merged.layers.map((item) => item.id)).toEqual(['untouched', 'merged', 'top']);
    expect(merged.selectedLayerIds).toEqual(new Set(['merged']));
    expect(merged.history.past).toHaveLength(1);
    expect(htvReducer(merged, { type: 'UNDO' }).layers).toEqual(layers);
  });

  it('keeps locked, hidden, missing and cross-placement layers intact', () => {
    for (const change of [{ locked: true }, { visible: false }, { id: 'missing' }, { placementId: 'full-front' as const }]) {
      const state = { ...structuredClone(DEFAULT_HTV_STATE), layers: [first, { ...last, ...change }] };
      expect(htvReducer(state, merge)).toBe(state);
    }
  });
});
