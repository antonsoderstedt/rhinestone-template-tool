import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer, type EditorState } from '../app/editor/EditorState';
import type { DesignPart } from '../app/editor/designParts';

const part = (id: string): DesignPart => ({
  id,
  name: id,
  offsetX: 0,
  offsetY: 0,
  stones: [{ id: `${id}-s`, center: { x: 5, y: 5 }, holeDiameterMm: 3, stoneSize: 'SS10' } as never],
});

describe('objects on the canvas', () => {
  it('Undo steps back through the most recent change, whether it was to the parts or to the stones', () => {
    let state: EditorState = structuredClone(DEFAULT_EDITOR_STATE);
    state = editorReducer(state, { type: 'ADD_PART', part: part('part-1') });
    expect(state.parts).toHaveLength(1);
    expect(state.lastUndoTarget).toBe('parts');
    state = editorReducer(state, { type: 'REMOVE_PART', id: 'part-1' });
    expect(state.parts).toHaveLength(0);
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts).toHaveLength(1);
    state = editorReducer(state, { type: 'REDO_ANY' });
    expect(state.parts).toHaveLength(0);
  });

  it('forgets the picked object when it is removed', () => {
    let state: EditorState = structuredClone(DEFAULT_EDITOR_STATE);
    state = editorReducer(state, { type: 'ADD_PART', part: part('part-1') });
    state = editorReducer(state, { type: 'SET_SELECTED_OBJECT', id: 'part-1' });
    expect(state.selectedObjectId).toBe('part-1');
    state = editorReducer(state, { type: 'REMOVE_PART', id: 'part-1' });
    expect(state.selectedObjectId).toBeNull();
  });
});
