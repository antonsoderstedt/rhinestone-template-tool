import { describe, expect, it } from 'vitest';
import { mirrorSelection, rotateSelection } from '../src/lib/rhinestone-engine/index';

const stone = (id: string, x: number, y: number, d = 3) => ({ id, center: { x, y }, holeDiameterMm: d });
const pairwiseMin = (list: ReturnType<typeof stone>[]) => {
  let min = Infinity;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    min = Math.min(min, Math.hypot(list[i].center.x - list[j].center.x, list[i].center.y - list[j].center.y));
  }
  return min;
};

describe('mirrorSelection / rotateSelection (plan 3.1)', () => {
  const stones = [stone('a', 10, 10), stone('b', 14, 10), stone('c', 14, 16), stone('far', 60, 60)];
  const sel = new Set(['a', 'b', 'c']);

  it('mirrors left-right around the middle of the selection and leaves others alone', () => {
    const r = mirrorSelection(stones, sel, 'horizontal');
    expect(r.changed).toBe(true);
    expect(r.stones.find((s) => s.id === 'a')!.center).toEqual({ x: 14, y: 10 });
    expect(r.stones.find((s) => s.id === 'c')!.center).toEqual({ x: 10, y: 16 });
    expect(r.stones.find((s) => s.id === 'far')).toBe(stones[3]);
  });

  it('mirroring twice gives the original positions', () => {
    const once = mirrorSelection(stones, sel, 'vertical').stones;
    const twice = mirrorSelection(once, sel, 'vertical').stones;
    expect(twice.map((s) => s.center)).toEqual(stones.map((s) => s.center));
  });

  it('rotating 90 degrees keeps the gaps between selected stones and four turns come home', () => {
    const r = rotateSelection(stones, sel, 90);
    expect(r.changed).toBe(true);
    const before = pairwiseMin(stones.filter((s) => sel.has(s.id)));
    const after = pairwiseMin(r.stones.filter((s) => sel.has(s.id)));
    expect(after).toBeCloseTo(before, 5);
    let turned = stones;
    for (let i = 0; i < 4; i++) turned = rotateSelection(turned, sel, 90).stones;
    turned.forEach((s, i) => {
      expect(s.center.x).toBeCloseTo(stones[i].center.x, 5);
      expect(s.center.y).toBeCloseTo(stones[i].center.y, 5);
    });
  });

  it('refuses when the moved stones would hit an unselected stone', () => {
    // a stone just where the mirrored "a" would land
    const blocked = [...stones, stone('blocker', 14, 10.5)].filter((s) => s.id !== 'b');
    const r = mirrorSelection(blocked, new Set(['a', 'c']), 'horizontal');
    expect(r.changed).toBe(false);
    expect(r.reason).toBe('would-collide');
    expect(r.stones.map((s) => s.center)).toEqual(blocked.map((s) => s.center));
  });

  it('refuses to leave the page when a page is given', () => {
    const r = rotateSelection([stone('a', 2, 2), stone('b', 2, 20)], new Set(['a', 'b']), 90, { page: { widthMm: 10, heightMm: 30 } });
    expect(r.changed).toBe(false);
    expect(r.reason).toBe('outside-page');
  });

  it('an empty selection changes nothing and is deterministic', () => {
    const r = mirrorSelection(stones, new Set(), 'horizontal');
    expect(r).toMatchObject({ changed: false, reason: 'empty-selection' });
    expect(rotateSelection(stones, sel, 37)).toEqual(rotateSelection(stones, sel, 37));
  });
});

import { DEFAULT_EDITOR_STATE, editorReducer } from '../app/editor/EditorState';

describe('flip and turn can be undone (plan 3.1)', () => {
  it('REPLACE_STONES with a mirrored selection is undone by UNDO', () => {
    let state = structuredClone(DEFAULT_EDITOR_STATE);
    state = editorReducer(state, {
      type: 'SET_TEMPLATE',
      template: { id: 't', name: 't', unit: 'mm', stones: [
        { id: 'a', center: { x: 10, y: 10 }, holeDiameterMm: 3, stoneSize: 'SS10' },
        { id: 'b', center: { x: 20, y: 10 }, holeDiameterMm: 3, stoneSize: 'SS10' },
      ] },
    });
    state = editorReducer(state, { type: 'CONVERT_TO_EDITABLE' });
    const result = mirrorSelection(state.editableTemplate.stones, new Set(['a', 'b']), 'horizontal');
    state = editorReducer(state, { type: 'REPLACE_STONES', stones: result.stones });
    expect(state.editableTemplate.stones.find((s) => s.id === 'a')!.center.x).toBe(20);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.editableTemplate.stones.find((s) => s.id === 'a')!.center.x).toBe(10);
  });
});
